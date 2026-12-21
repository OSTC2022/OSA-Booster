import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { isValidPhone, normalizePhone } from "@/lib/format";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 간편 로그인 — 이름 + 전화번호. 없으면 needsOnboarding=true. 있으면 소속 크루방으로 바로 이동 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  const name = str(body.name);
  const phone = normalizePhone(str(body.phone));

  if (name.length < 2) return jsonError("이름을 2자 이상 입력해 주세요.");
  if (!isValidPhone(phone)) return jsonError("전화번호를 정확히 입력해 주세요.");

  const db = getDb();
  const { data, error } = await db
    .from("crew_members")
    .select("*")
    .eq("name", name)
    .eq("phone", phone)
    .maybeSingle();
  if (error) return jsonError("로그인 중 오류가 발생했습니다.", 500);
  if (!data) {
    return jsonOk({ needsOnboarding: true, name, phone });
  }

  const member = data as CrewMemberRow;
  const token = createSessionToken();
  const { error: updateError } = await db
    .from("crew_members")
    .update({ session_token: token, updated_at: new Date().toISOString() })
    .eq("id", member.id);
  if (updateError) return jsonError("로그인 중 오류가 발생했습니다.", 500);

  const response = jsonOk({
    needsOnboarding: false,
    member: {
      id: member.id,
      name: member.name,
      crewRole: member.crew_role,
      platformRole: member.platform_role,
    },
    // 소속 크루가 있으면 로그인 직후 그 크루방으로 자동 이동 (next 파라미터는 클라이언트에서 우선 적용)
    redirect: `/crews/${member.crew_id}/room`,
  });
  setSessionCookie(response, token);
  return response;
}
