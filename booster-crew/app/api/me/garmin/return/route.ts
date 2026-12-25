import { cookies } from "next/headers";
import { NextResponse } from "next/server";

/**
 * 가민 연동 복귀 중계 — 원스텝 가민 콜백은 크루원의 /me?garmin=connected&bf=... 로 되돌려 보낸다.
 * `/pace` 에서 연동을 시작해 복귀 경로 쿠키(crew_garmin_return)가 있으면
 * 허용 목록(/pace)을 통과한 경우에만 그 화면으로 302 시키고 쿠키를 지운다.
 * 허용되지 않은 값이면 기존처럼 /me 로 보낸다.
 */
export const dynamic = "force-dynamic";

const ALLOWLIST = ["/pace"] as const;

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const jar = await cookies();
  const rawSaved = jar.get("crew_garmin_return")?.value ?? "";
  let saved = rawSaved;
  try {
    saved = decodeURIComponent(rawSaved);
  } catch {
    // malformed encoding — 원문 그대로 비교
  }
  const target = (ALLOWLIST as readonly string[]).includes(saved) ? saved : "/me";

  // 브라우저가 실제로 접속한 호스트 기준으로 복귀 URL 을 만든다 (프록시 뒤에서도 도메인 유지)
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || requestUrl.protocol.replace(":", "");
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host") ||
    requestUrl.host;
  const out = new URL(target, `${proto}://${host}`);
  for (const key of ["garmin", "bf", "reason"] as const) {
    const value = requestUrl.searchParams.get(key);
    if (value) out.searchParams.set(key, value);
  }
  const response = NextResponse.redirect(out.toString());
  response.cookies.set("crew_garmin_return", "", { path: "/", maxAge: 0 });
  return response;
}
