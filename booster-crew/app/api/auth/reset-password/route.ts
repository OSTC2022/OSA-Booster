import type { NextRequest } from "next/server";

import { isValidPassword, passwordRuleText } from "@/lib/account";
import { jsonError, jsonOk, readJsonBody } from "@/lib/api";
import { hashPassword } from "@/lib/password";
import { hashResetToken } from "@/lib/password-reset";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type ResetTokenRow = {
  id: string;
  member_id: string;
  expires_at: string;
  used_at: string | null;
};

async function findValidToken(token: string): Promise<ResetTokenRow | null> {
  if (!token || !/^[a-f0-9]{32,128}$/i.test(token)) return null;
  const db = getDb();
  const nowIso = new Date().toISOString();
  const { data } = await db
    .from("crew_password_reset_tokens")
    .select("id, member_id, expires_at, used_at")
    .eq("token_hash", hashResetToken(token))
    .is("used_at", null)
    .gt("expires_at", nowIso)
    .maybeSingle();
  return (data as ResetTokenRow | null) ?? null;
}

/** 재설정 링크 유효성 확인 (토큰이 유효한지만 반환) */
export async function GET(request: NextRequest) {
  // 비번 찾기/재설정 — IP당 10회/분
  const limited = await enforceRateLimit(request, "auth:reset-password");
  if (limited) return limited;
  const token = (request.nextUrl.searchParams.get("token") ?? "").trim();
  const row = await findValidToken(token);
  return jsonOk({ valid: Boolean(row), expiresAt: row?.expires_at ?? null });
}

/**
 * 비밀번호 재설정 — 유효한 일회용 토큰(30분, 미사용)이면 새 비밀번호를 scrypt 해시로 저장하고
 * 토큰을 즉시 폐기(used_at 기록 · token_plain 삭제)한다. 기존 로그인 세션도 끊는다.
 */
export async function POST(request: Request) {
  // 비번 찾기/재설정 — IP당 10회/분
  const limited = await enforceRateLimit(request, "auth:reset-password");
  if (limited) return limited;
  const body = await readJsonBody(request);
  const token = String(body.token ?? "").trim();
  const password = typeof body.password === "string" ? body.password : "";

  if (!isValidPassword(password)) return jsonError(passwordRuleText(), 400);

  const row = await findValidToken(token);
  if (!row) {
    return jsonError("재설정 링크가 만료되었거나 이미 사용되었습니다. 비밀번호 찾기를 다시 요청해 주세요.", 410);
  }

  const db = getDb();
  const nowIso = new Date().toISOString();

  const { error: memberError } = await db
    .from("crew_members")
    .update({ password_hash: hashPassword(password), session_token: null, updated_at: nowIso })
    .eq("id", row.member_id);
  if (memberError) return jsonError("비밀번호를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  // 비밀번호 재설정 시 모든 기기의 기존 로그인 세션을 끊는다
  await db.from("crew_sessions").delete().eq("member_id", row.member_id);

  const { error: tokenError } = await db
    .from("crew_password_reset_tokens")
    .update({ used_at: nowIso, token_plain: null })
    .eq("id", row.id)
    .is("used_at", null);
  if (tokenError) return jsonError("재설정 토큰을 폐기하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);

  return jsonOk({ redirect: "/login?reset=1" });
}
