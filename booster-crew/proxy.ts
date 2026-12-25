import { NextResponse, type NextRequest } from "next/server";

import { INVITE_COOKIE, INVITE_COOKIE_MAX_AGE, sanitizeInviteSlug } from "@/lib/invite-links";

/**
 * 크루원(CrewOne) 프록시(Next 16 구 middleware) — 초대 링크 ?from=<slug> 첫 유입 캡처만 담당한다.
 *
 *  · 어느 경로든 쿼리 파라미터 from 이 있으면 [a-z0-9_-]{1,40}(소문자 변환)으로 정제해
 *    First-touch 쿠키 crewone_from(30일 · Path=/ · SameSite=Lax)에 저장한다.
 *  · 이미 유효한 슬러그가 쿠키에 있으면 덮어쓰지 않는다(첫 유입 유지 — 빈 값·잘못된 값일 때만 새로 저장).
 *  · 화면 렌더링은 절대 막지 않는다 — 응답을 그대로 통과시키고 쿠키만 얹는다.
 *  · 방문 카운트는 InviteTracker(클라이언트)가 POST /api/track/invite 로 세션당 1회 기록한다.
 *  · 보안 헤더·인증·API 라우트는 건드리지 않는다(api·정적 파일은 matcher 에서 제외).
 */
export function proxy(request: NextRequest) {
  const fromParam = request.nextUrl.searchParams.get("from");
  if (fromParam === null) return NextResponse.next();

  const slug = sanitizeInviteSlug(fromParam);
  if (!slug) return NextResponse.next();

  // First-touch — 기존 값이 있으면 유지
  const existing = sanitizeInviteSlug(request.cookies.get(INVITE_COOKIE)?.value);
  if (existing) return NextResponse.next();

  const response = NextResponse.next();
  response.cookies.set(INVITE_COOKIE, slug, {
    maxAge: INVITE_COOKIE_MAX_AGE,
    path: "/",
    sameSite: "lax",
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}

export const config = {
  matcher: [
    // API·정적 파일·이미지 등 확장자가 있는 경로는 제외 — 페이지만 본다
    "/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|sitemap.xml|sw.js|.*\\..*).*)",
  ],
};
