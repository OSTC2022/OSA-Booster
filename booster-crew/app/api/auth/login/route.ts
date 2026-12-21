import { isEmailLike, normalizeUsername } from "@/lib/account";
import { jsonError, jsonOk, readJsonBody } from "@/lib/api";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 정식 로그인 — 아이디(또는 이메일) + 비밀번호. 로그인 상태 유지는 60일 쿠키 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  const username = normalizeUsername(body.username);
  const password = typeof body.password === "string" ? body.password : "";
  const remember = body.remember !== false;

  if (!username) return jsonError("아이디를 입력해 주세요.");
  if (!password) return jsonError("비밀번호를 입력해 주세요.");

  const db = getDb();
  let memberRow: CrewMemberRow | null = null;
  const { data: byUsername, error } = await db
    .from("crew_members")
    .select("*")
    .eq("username", username)
    .maybeSingle();
  if (error) return jsonError("로그인 중 오류가 발생했습니다.", 500);
  if (byUsername) memberRow = byUsername as CrewMemberRow;
  if (!memberRow && isEmailLike(username)) {
    const { data: byEmail } = await db
      .from("crew_members")
      .select("*")
      .eq("email", username)
      .maybeSingle();
    if (byEmail) memberRow = byEmail as CrewMemberRow;
  }

  if (!memberRow) return jsonError("아이디 또는 비밀번호가 올바르지 않습니다.", 401);
  if (!memberRow.password_hash) {
    return jsonError(
      "아직 아이디·비밀번호를 등록하지 않은 기존 회원입니다. '기존 회원 입장'으로 들어온 뒤 내 기록에서 등록해 주세요.",
      409,
      { code: "LEGACY_ACCOUNT" },
    );
  }
  if (!verifyPassword(password, memberRow.password_hash)) {
    return jsonError("아이디 또는 비밀번호가 올바르지 않습니다.", 401);
  }

  const token = createSessionToken();
  const { error: updateError } = await db
    .from("crew_members")
    .update({ session_token: token, updated_at: new Date().toISOString() })
    .eq("id", memberRow.id);
  if (updateError) return jsonError("로그인 중 오류가 발생했습니다.", 500);

  const response = jsonOk({
    member: { id: memberRow.id, name: memberRow.name },
    crew: { id: memberRow.crew_id },
    redirect: "/home",
  });
  setSessionCookie(response, token, remember);
  return response;
}
