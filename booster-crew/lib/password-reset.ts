import { createHash, randomBytes } from "crypto";

/** 크루허브 비밀번호 재설정 토큰 — 32바이트 랜덤(64자 hex), 해시로만 저장, 30분 만료, 1회 사용 */
export const RESET_TOKEN_TTL_MINUTES = 30;

export function createResetToken(): string {
  return randomBytes(32).toString("hex");
}

export function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function resetTokenExpiryIso(nowMs: number = Date.now()): string {
  return new Date(nowMs + RESET_TOKEN_TTL_MINUTES * 60_000).toISOString();
}

export function resetPasswordUrl(siteUrl: string, token: string): string {
  const base = siteUrl.replace(/\/+$/, "");
  return `${base}/reset-password?token=${encodeURIComponent(token)}`;
}

export function siteUrlFromEnv(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://osa-booster.vercel.app";
}
