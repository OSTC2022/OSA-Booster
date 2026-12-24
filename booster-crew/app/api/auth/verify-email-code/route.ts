import { isEmailLike } from "@/lib/account";
import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { verifyPassword } from "@/lib/password";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const MAX_ATTEMPTS = 5;

/** 회원가입 이메일 인증번호 6자리 확인 (5회 오입력 잠금) */
export async function POST(request: Request) {
  // 인증번호 무작위 대입 방지 — IP당 10회/분 (이메일별 5회 잠금은 아래에서 다시 검사)
  const limited = await enforceRateLimit(request, "auth:verify-email-code");
  if (limited) return limited;
  const body = await readJsonBody(request);
  const email = str(body.email).trim().toLowerCase();
  const code = str(body.code).replace(/[^0-9]/g, "");
  if (!email || !isEmailLike(email)) return jsonError("올바른 이메일 주소를 입력해 주세요.");
  if (code.length !== 6) return jsonError("6자리 인증번호를 입력해 주세요.");

  const db = getDb();
  const { data: rows } = await db
    .from("crew_email_verifications")
    .select("id, code_hash, expires_at, verified_at, attempts, created_at")
    .eq("email", email)
    .order("created_at", { ascending: false })
    .limit(1);
  const row = ((rows ?? []) as {
    id: string;
    code_hash: string;
    expires_at: string;
    verified_at: string | null;
    attempts: number;
  }[])[0];
  if (!row) return jsonError("인증번호를 먼저 발송해 주세요.");
  if (row.verified_at) return jsonOk({ verified: true, message: "이미 인증된 이메일입니다." });
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return jsonError("인증번호가 만료되었습니다. 인증번호를 다시 발송해 주세요.");
  }
  if (Number(row.attempts ?? 0) >= MAX_ATTEMPTS) {
    return jsonError("인증번호를 5회 잘못 입력해 잠겼습니다. 인증번호를 다시 발송해 주세요.", 429);
  }

  if (!verifyPassword(code, row.code_hash)) {
    const nextAttempts = Number(row.attempts ?? 0) + 1;
    await db
      .from("crew_email_verifications")
      .update({ attempts: nextAttempts, updated_at: new Date().toISOString() })
      .eq("id", row.id);
    if (nextAttempts >= MAX_ATTEMPTS) {
      return jsonError("인증번호를 5회 잘못 입력해 잠겼습니다. 인증번호를 다시 발송해 주세요.", 429);
    }
    return jsonError(`인증번호가 일치하지 않습니다. (남은 시도 ${MAX_ATTEMPTS - nextAttempts}회)`);
  }

  const { error } = await db
    .from("crew_email_verifications")
    .update({ verified_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", row.id);
  if (error) return jsonError("이메일 인증을 저장하지 못했습니다.", 500);
  return jsonOk({ verified: true, message: "이메일 인증이 완료되었습니다." });
}
