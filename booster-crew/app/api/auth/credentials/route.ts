import {
  isEmailLike,
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  passwordRuleText,
  usernameRuleText,
} from "@/lib/account";
import { jsonError, jsonOk, readJsonBody, requireSession } from "@/lib/api";
import { hashPassword, verifyPassword } from "@/lib/password";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 아이디·비밀번호 등록/변경 (로그인한 크루원 본인).
 *  · 기존 회원(이름+연락처로만 가입)이 처음 등록할 때는 현재 비밀번호 없이 가능
 *  · 이미 비밀번호가 있으면 현재 비밀번호를 확인한 뒤 변경
 */
export async function POST(request: Request) {
  // 비밀번호 변경 시도 무작위 대입 방지 — IP당 10회/분
  const limited = await enforceRateLimit(request, "auth:credentials");
  if (limited) return limited;
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  const body = await readJsonBody(request);
  const username = normalizeUsername(body.username);
  const password = typeof body.password === "string" ? body.password : "";
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";

  if (!isValidUsername(username)) return jsonError(usernameRuleText());
  if (!isValidPassword(password)) return jsonError(passwordRuleText());

  if (member.password_hash) {
    if (!verifyPassword(currentPassword, member.password_hash)) {
      return jsonError("현재 비밀번호가 올바르지 않습니다.", 401);
    }
  }

  const db = getDb();
  const { data: existing } = await db
    .from("crew_members")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (existing && (existing as { id: string }).id !== member.id) {
    return jsonError("이미 사용 중인 아이디입니다. 다른 아이디를 입력해 주세요.", 409);
  }
  if (isEmailLike(username)) {
    const { data: existingEmail } = await db
      .from("crew_members")
      .select("id")
      .eq("email", username)
      .maybeSingle();
    if (existingEmail && (existingEmail as { id: string }).id !== member.id) {
      return jsonError("이미 가입된 이메일입니다. 다른 아이디를 입력해 주세요.", 409);
    }
  }

  const { error } = await db
    .from("crew_members")
    .update({
      username,
      email: isEmailLike(username) ? username : member.email ?? null,
      password_hash: hashPassword(password),
      updated_at: new Date().toISOString(),
    })
    .eq("id", member.id);
  if (error) {
    if (error.code === "23505") {
      return jsonError("이미 사용 중인 아이디입니다. 다른 아이디를 입력해 주세요.", 409);
    }
    return jsonError(error.message, 500);
  }

  return jsonOk({ username });
}
