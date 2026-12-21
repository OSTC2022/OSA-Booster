import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * [가민 자동 연동] 버튼 → 원스텝(OneStep-Coach) 가민 브릿지로 이동.
 * onesteptc.com/api/garmin/connect?mode=booster&bm=<크루원 id>&bt=<link token>
 * → 가민 OAuth 승인 → onesteptc.com/api/garmin/callback 이 crew_garmin_connections 에 저장 후
 *   이 사이트(/me?garmin=connected)로 되돌려 보낸다.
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
  return NextResponse.redirect(url.toString());
}
