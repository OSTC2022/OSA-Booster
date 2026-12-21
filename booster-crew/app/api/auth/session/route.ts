import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { isValidPhone, normalizePhone } from "@/lib/format";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 간편 로그인 — 이름 + 전화번호. 없으면 needsOnboarding=true */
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
    redirect: ["owner", "manager"].includes(member.crew_role)
      ? "/crew"
      : member.platform_role === "admin"
        ? "/admin"
        : "/me",
  });
  setSessionCookie(response, token);
  return response;
}
