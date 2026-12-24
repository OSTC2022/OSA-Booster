import { isEmailLike, normalizeUsername } from "@/lib/account";
import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { isValidPhone, normalizePhone } from "@/lib/format";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  MAIL_NOT_CONFIGURED_MESSAGE,
  buildPasswordResetEmail,
  isMailConfigured,
  sendMail,
} from "@/lib/mailer";
import {
  RESET_TOKEN_TTL_MINUTES,
  createResetToken,
  hashResetToken,
  resetPasswordUrl,
  resetTokenExpiryIso,
  siteUrlFromEnv,
} from "@/lib/password-reset";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * 비밀번호 찾기 요청
 *  · 아이디(또는 이메일) + 이름 + 연락처(또는 이메일)가 모두 일치하는 계정이 있으면
 *    일회용 랜덤 토큰(해시 저장 · 30분 만료 · 1회 사용)을 만들고, 등록된 이메일로 브랜드 메일을 보낸다.
 *  · 계정 존재 여부·토큰·재설정 링크는 응답에 절대 직접 노출하지 않는다.
 *  · 메일 발송 서비스(RESEND_API_KEY / SMTP_URL)가 연결되지 않았으면 발송하지 못했음을 안내한다.
 *    (플랫폼 관리자 /admin 에서 요청된 재설정 링크를 확인·전달할 수 있다)
 */
export async function POST(request: Request) {
  // 메일 발송이 있는 인증 API — IP당 5회/분
  const limited = await enforceRateLimit(request, "auth:forgot-password");
  if (limited) return limited;
  const body = await readJsonBody(request);
  const username = normalizeUsername(body.username);
  const name = str(body.name);
  const contactRaw = str(body.contact);

  if (!username) return jsonError("아이디(또는 이메일)를 입력해 주세요.");
  if (name.length < 2) return jsonError("이름을 2자 이상 입력해 주세요.");
  if (!contactRaw) return jsonError("연락처(또는 이메일)를 입력해 주세요.");

  const contactIsEmail = isEmailLike(contactRaw.toLowerCase());
  const contactEmail = contactIsEmail ? contactRaw.toLowerCase() : "";
  const contactPhone = contactIsEmail ? "" : normalizePhone(contactRaw);
  if (!contactIsEmail && !isValidPhone(contactPhone)) {
    return jsonError("연락처(또는 이메일)를 정확히 입력해 주세요.");
  }

  const db = getDb();
  let member: CrewMemberRow | null = null;
  const { data: byUsername } = await db
    .from("crew_members")
    .select("*")
    .eq("username", username)
    .maybeSingle();
  if (byUsername) member = byUsername as CrewMemberRow;
  if (!member && isEmailLike(username)) {
    const { data: byEmail } = await db.from("crew_members").select("*").eq("email", username).maybeSingle();
    if (byEmail) member = byEmail as CrewMemberRow;
  }

  const mailReady = isMailConfigured();
  const genericOk = "입력하신 정보와 일치하는 계정이 있으면 재설정 안내를 보내드립니다. 메일함에서 [크루원] 비밀번호 재설정 안내를 확인해 주세요. (링크 유효시간 30분)";

  const contactMatches = Boolean(
    member &&
      member.name.trim() === name &&
      (contactIsEmail
        ? (member.email ?? "").trim().toLowerCase() === contactEmail ||
          (member.username ?? "").trim().toLowerCase() === contactEmail
        : normalizePhone(member.phone ?? "") === contactPhone),
  );

  if (!member || !contactMatches) {
    // 계정이 없거나 정보가 다름 — 응답으로 계정 존재 여부를 드러내지 않는다
    return jsonOk({ sent: false, message: mailReady ? genericOk : MAIL_NOT_CONFIGURED_MESSAGE });
  }

  // 이전 미사용 토큰은 폐기 (한 계정에 유효 토큰 1개만)
  await db
    .from("crew_password_reset_tokens")
    .update({ used_at: new Date().toISOString(), token_plain: null })
    .eq("member_id", member.id)
    .is("used_at", null);

  const token = createResetToken();
  const { error: insertError } = await db.from("crew_password_reset_tokens").insert({
    member_id: member.id,
    token_hash: hashResetToken(token),
    token_plain: token,
    expires_at: resetTokenExpiryIso(),
    requested_contact: contactIsEmail ? contactEmail : contactPhone,
  });
  if (insertError) {
    console.error("[forgot-password] token insert failed:", insertError.message);
    return jsonError("재설정 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }

  const toEmail =
    (member.email ?? "").trim().toLowerCase() ||
    (isEmailLike(username) ? username : contactIsEmail ? contactEmail : "");

  if (mailReady && toEmail) {
    const resetUrl = resetPasswordUrl(siteUrlFromEnv(), token);
    const mail = buildPasswordResetEmail({
      name: member.name,
      username: member.username ?? null,
      resetUrl,
      expiresMinutes: RESET_TOKEN_TTL_MINUTES,
      siteUrl: siteUrlFromEnv(),
    });
    const result = await sendMail({ to: toEmail, ...mail });
    if (result.delivered) {
      return jsonOk({ sent: true, message: genericOk });
    }
    return jsonOk({ sent: false, message: MAIL_NOT_CONFIGURED_MESSAGE });
  }

  // 등록된 이메일이 없거나 메일 발송 서비스가 아직 연결되지 않음 → 운영자 전달 안내
  console.info(
    "[forgot-password] reset token issued without email delivery — member",
    member.id,
    mailReady ? "(no email on account)" : "(mail not configured)",
  );
  return jsonOk({ sent: false, message: MAIL_NOT_CONFIGURED_MESSAGE });
}
