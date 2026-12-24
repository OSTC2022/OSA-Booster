import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { issueSession, setSessionCookie } from "@/lib/auth";
import { isValidPhone, normalizePhone } from "@/lib/format";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 기존 회원 간편 입장 — 이름 + 연락처. 없으면 needsOnboarding=true. 있으면 크루원 메인 홈으로 이동 */
export async function POST(request: Request) {
  // 간편 입장(로그인과 동일) — IP당 20회/분
  const limited = await enforceRateLimit(request, "auth:session");
  if (limited) return limited;
  const body = await readJsonBody(request);
  const name = str(body.name);
  const phone = normalizePhone(str(body.phone));
  const remember = body.remember !== false;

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
  const token = await issueSession(member.id, remember);

  const response = jsonOk({
    needsOnboarding: false,
    member: {
      id: member.id,
      name: member.name,
      crewRole: member.crew_role,
      platformRole: member.platform_role,
    },
    // 로그인 직후 크루원 메인 홈으로 이동 (next 파라미터는 클라이언트에서 우선 적용)
    redirect: "/home",
  });
  setSessionCookie(response, token, remember);
  return response;
}
