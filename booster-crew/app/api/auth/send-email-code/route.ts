import { randomInt } from "node:crypto";

import { isEmailLike } from "@/lib/account";
import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { buildEmailVerificationEmail, sendMail } from "@/lib/mailer";
import { hashPassword } from "@/lib/password";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const COOLDOWN_SECONDS = 60;
const EXPIRES_MINUTES = 10;

/** 회원가입 이메일 6자리 인증번호 발송 (1분 쿨타임) */
export async function POST(request: Request) {
  // 메일 발송이 있는 인증 API — IP당 5회/분 (같은 이메일 1분 쿨타임은 아래에서 다시 검사)
  const limited = await enforceRateLimit(request, "auth:send-email-code");
  if (limited) return limited;
  const body = await readJsonBody(request);
  const email = str(body.email).trim().toLowerCase();
  if (!email || !isEmailLike(email)) return jsonError("올바른 이메일 주소를 입력해 주세요.");

  const db = getDb();
  const { data: existing } = await db
    .from("crew_members")
    .select("id")
    .ilike("email", email)
    .maybeSingle();
  if (existing) {
    return jsonError("이미 가입된 이메일입니다. 비밀번호 찾기를 이용해 주세요.", 409);
  }

  const { data: latestRows } = await db
    .from("crew_email_verifications")
    .select("id, created_at")
    .eq("email", email)
    .order("created_at", { ascending: false })
    .limit(1);
  const latest = ((latestRows ?? []) as { id: string; created_at: string }[])[0];
  if (latest) {
    const elapsed = (Date.now() - new Date(latest.created_at).getTime()) / 1000;
    if (elapsed < COOLDOWN_SECONDS) {
      const wait = Math.max(1, Math.ceil(COOLDOWN_SECONDS - elapsed));
      return jsonError(`인증번호는 ${wait}초 후에 다시 발송할 수 있습니다.`, 429);
    }
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + EXPIRES_MINUTES * 60_000).toISOString();
  const { error } = await db.from("crew_email_verifications").insert({
    email,
    code_hash: hashPassword(code),
    expires_at: expiresAt,
    attempts: 0,
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
  });
  if (error) return jsonError("인증번호를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);

  const mail = buildEmailVerificationEmail({ code, expiresMinutes: EXPIRES_MINUTES });
  const result = await sendMail({ to: email, ...mail });

  if (!result.delivered && result.provider !== "none") {
    return jsonError("인증번호 메일을 발송하지 못했습니다. 잠시 후 다시 시도해 주세요.", 502);
  }

  const payload: Record<string, unknown> = {
    ok: true,
    sent: result.delivered,
    provider: result.provider,
    expiresInSeconds: EXPIRES_MINUTES * 60,
    cooldownSeconds: COOLDOWN_SECONDS,
  };
  if (!result.delivered) {
    // 메일 서버 연결 전 초기 운영/개발 환경: 화면에서 안내할 테스트 인증번호를 함께 돌려준다.
    payload.devCode = code;
    payload.message =
      "메일 발송 서비스 연결 전이라 테스트 인증번호를 화면에 안내합니다. 메일 서버 연결 후에는 이메일로만 발송됩니다.";
  } else {
    payload.message = `인증번호를 ${email}로 보냈습니다. ${EXPIRES_MINUTES}분 안에 입력해 주세요.`;
  }
  return jsonOk(payload);
}
