import { randomBytes } from "crypto";
import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import {
  buildCorosAuthorizeUrl,
  corosRedirectUri,
  COROS_STATE_COOKIE,
  COROS_STATE_MAX_AGE,
  getCorosConfig,
} from "@/lib/coros";

export const dynamic = "force-dynamic";

/**
 * [코로스 연동하기] -> COROS OAuth 승인 화면으로 이동.
 *  · COROS_CLIENT_ID / COROS_CLIENT_SECRET 이 아직 없으면(파트너 승인 전)
 *    친절한 "코로스 연동 승인 대기 중" 안내만 돌려준다 (JSON 요청 → JSON, 브라우저 → /me?coros=pending).
 *  · 승인 후에는 state 를 httpOnly 쿠키(10분)에 묶어 두고 callback 에서 검증한다.
 *  · 공식 문서 §3.1: https://open.coros.com/oauth2/authorize?client_id=&redirect_uri=&state=&response_type=code
 */
export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const target: "/me" | "/account" = reqUrl.searchParams.get("next") === "/account" ? "/account" : "/me";
  const wantsJson = (request.headers.get("accept") ?? "").includes("application/json");

  const session = await getSession();
  if (!session) {
    if (wantsJson) return NextResponse.json({ ok: false, error: "로그인이 필요합니다." }, { status: 401 });
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(target)}`, reqUrl.origin));
  }

  const cfg = getCorosConfig();
  if (!cfg.configured) {
    const message = "코로스 연동 승인 대기 중입니다. 코로스 파트너 승인 후 활성화됩니다.";
    if (wantsJson) {
      return NextResponse.json({ ok: false, status: "pending", message }, { status: 200 });
    }
    return NextResponse.redirect(new URL(`${target}?coros=pending`, reqUrl.origin));
  }

  const state = randomBytes(16).toString("hex");
  const authUrl = buildCorosAuthorizeUrl({
    clientId: cfg.clientId,
    redirectUri: corosRedirectUri(),
    state,
  });
  const response = NextResponse.redirect(authUrl);
  response.cookies.set(COROS_STATE_COOKIE, `${state}.${session.member.id}.${target === "/account" ? "account" : "me"}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COROS_STATE_MAX_AGE,
  });
  return response;
}
