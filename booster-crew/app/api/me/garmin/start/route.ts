import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** 가민 연동 후 /pace 로 되돌아올 수 있는 복귀 경로 허용 목록 (내부 상대 경로만) */
const GARMIN_RETURN_ALLOWLIST = ["/pace"] as const;
/** 연동 후 복귀할 화면을 기억하는 임시 쿠키 — 가민 OAuth 승인을 다녀오는 동안만 유지(10분) */
export const CREW_GARMIN_RETURN_COOKIE = "crew_garmin_return";
export const CREW_GARMIN_RETURN_MAX_AGE = 600;

export function sanitizeGarminReturnPath(raw: string | null | undefined): string | null {
  const value = String(raw ?? "").trim();
  return (GARMIN_RETURN_ALLOWLIST as readonly string[]).includes(value) ? value : null;
}

/**
 * [가민 자동 연동] 버튼 → 원스텝(OneStep-Coach) 가민 브릿지로 이동.
 * onesteptc.com/api/garmin/connect?mode=booster&bm=<크루원 id>&bt=<link token>
 * → 가민 OAuth 승인 → onesteptc.com/api/garmin/callback 이 crew_garmin_connections 에 저장 후
 *   이 사이트(/me?garmin=connected &bf=...)로 되돌려 보낸다.
 *
 * ?next=/pace 로 들어오면(트레이닝 랩에서 연동 시작) 허용 목록을 통과한 경우에만
 * 복귀 경로를 임시 쿠키에 기억해 두고, /me 도착 시 /api/me/garmin/return 을 거쳐 /pace 로 돌려보낸다.
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  const base =
    process.env.ONESTEP_GARMIN_CONNECT_URL?.trim() || "https://onesteptc.com/api/garmin/connect";
  const url = new URL(base);
  url.searchParams.set("mode", "booster");
  url.searchParams.set("bm", session.member.id);
  url.searchParams.set("bt", session.member.garmin_link_token);
  const response = NextResponse.redirect(url.toString());

  const requestUrl = new URL(request.url);
  const nextPath = sanitizeGarminReturnPath(requestUrl.searchParams.get("next"));
  if (nextPath) {
    response.cookies.set(CREW_GARMIN_RETURN_COOKIE, nextPath, {
      httpOnly: true,
      secure: requestUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https",
      sameSite: "lax",
      path: "/",
      maxAge: CREW_GARMIN_RETURN_MAX_AGE,
    });
  }
  return response;
}
