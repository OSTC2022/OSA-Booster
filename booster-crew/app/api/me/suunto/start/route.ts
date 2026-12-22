import { randomBytes } from "crypto";
import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import {
  buildSuuntoAuthorizeUrl,
  getSuuntoConfig,
  SUUNTO_STATE_COOKIE,
  SUUNTO_STATE_MAX_AGE,
  suuntoRedirectUri,
} from "@/lib/suunto";

export const dynamic = "force-dynamic";

/**
 * [순토 연동하기] -> Suunto OAuth 승인 화면으로 이동.
 *  · SUUNTO_CLIENT_ID / SUUNTO_CLIENT_SECRET / SUUNTO_SUBSCRIPTION_KEY 가 아직 없으면(파트너 승인 전)
 *    친절한 "순토 연동 승인 대기 중" 안내만 돌려준다 (JSON 요청 → JSON, 브라우저 → /me?suunto=pending).
 *  · 승인 후에는 state 를 httpOnly 쿠키(10분)에 묶어 두고 callback 에서 검증한다.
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

  const cfg = getSuuntoConfig();
  if (!cfg.configured) {
    const message = "순토 연동 승인 대기 중입니다. 순토 파트너 승인 후 활성화됩니다.";
    if (wantsJson) {
      return NextResponse.json({ ok: false, status: "pending", message }, { status: 200 });
    }
    return NextResponse.redirect(new URL(`${target}?suunto=pending`, reqUrl.origin));
  }

  const state = randomBytes(16).toString("hex");
  const authUrl = buildSuuntoAuthorizeUrl({
    clientId: cfg.clientId,
    redirectUri: suuntoRedirectUri(),
    state,
  });
  const response = NextResponse.redirect(authUrl);
  response.cookies.set(SUUNTO_STATE_COOKIE, `${state}.${session.member.id}.${target === "/account" ? "account" : "me"}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SUUNTO_STATE_MAX_AGE,
  });
  return response;
}
