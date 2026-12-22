import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { corosRedirectUri, COROS_STATE_COOKIE, exchangeCorosCode, getCorosConfig } from "@/lib/coros";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 쿠키 헤더에서 단일 쿠키 값 읽기 (next/headers cookies() 없이 라우트 핸들러에서 사용) */
function readCookie(request: Request, name: string): string {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return "";
}

function clearStateCookie(response: NextResponse): NextResponse {
  response.cookies.set(COROS_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}

/**
 * 코로스 OAuth 콜백 — code → accessToken 교환 → openId 추출 → crew_coros_connections 저장.
 *  · 공식 문서 §3.1: 승인 거부 시 code 없이 state 만 돌아온다 → cancelled 처리.
 *  · 응답: 토큰 교환 후 /me?coros=connected (실패 시 /me?coros=error&reason=...)
 */
export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const code = (reqUrl.searchParams.get("code") ?? "").trim();
  const state = (reqUrl.searchParams.get("state") ?? "").trim();
  const oauthError = (reqUrl.searchParams.get("error") ?? "").trim();

  const cookieRaw = readCookie(request, COROS_STATE_COOKIE);
  const [cookieState, cookieMemberId, cookieTarget] = cookieRaw.split(".");
  const target = cookieTarget === "account" ? "/account" : "/me";

  const redirectWith = (query: string): NextResponse => {
    const response = NextResponse.redirect(new URL(`${target}?${query}`, reqUrl.origin));
    return clearStateCookie(response);
  };
  const fail = (reason: string) => redirectWith(`coros=error&reason=${encodeURIComponent(reason)}`);

  if (oauthError) return fail(oauthError === "access_denied" ? "cancelled" : oauthError);
  // COROS 는 사용자가 승인을 거부하면 code 없이 state 만 붙여 돌려보낸다 (§3.1.1)
  if (!code) return state ? fail("cancelled") : fail("missing_code");
  if (!state || !cookieState || state !== cookieState || !cookieMemberId) return fail("invalid_state");

  const session = await getSession();
  if (!session || session.member.id !== cookieMemberId) return fail("session_mismatch");

  const cfg = getCorosConfig();
  if (!cfg.configured) return fail("not_configured");

  const token = await exchangeCorosCode(code, corosRedirectUri());
  if (!token.ok) return fail(token.error);

  const openId = token.openId;
  if (!openId) return fail("openid_missing");

  const db = getDb();
  const memberId = session.member.id;

  // 같은 코로스 계정이 이미 다른 크루원에 연결돼 있으면 거절
  const { data: taken } = await db
    .from("crew_coros_connections")
    .select("member_id")
    .eq("coros_open_id", openId)
    .maybeSingle();
  if (taken && (taken as { member_id: string }).member_id !== memberId) {
    return fail("already_linked");
  }

  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + token.expiresIn * 1000).toISOString();
  const { error } = await db.from("crew_coros_connections").upsert(
    {
      member_id: memberId,
      coros_open_id: openId,
      access_token: token.accessToken,
      refresh_token: token.refreshToken,
      expires_at: expiresAt,
      scope: null,
      connected_at: nowIso,
      last_synced_at: null,
      updated_at: nowIso,
    },
    { onConflict: "member_id" },
  );
  if (error) {
    if (error.code === "23505") return fail("already_linked");
    console.error("[coros] callback upsert failed", error.code ?? "", error.message ?? "");
    return fail("save_failed");
  }

  return redirectWith("coros=connected");
}
