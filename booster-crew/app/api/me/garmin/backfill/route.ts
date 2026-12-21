import { jsonOk, requireSession } from "@/lib/api";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * [과거 가민 기록 불러오기] — 원스텝(onesteptc.com) 가민 브릿지의 /api/garmin/backfill 로 요청을 넘긴다.
 *  · 가민 OAuth 토큰·클라이언트 자격은 원스텝(OneStep-Coach) 쪽에만 있으므로,
 *    크루원 링크 토큰(mode=booster&bm=&bt=)으로 원스텝이 대신 Garmin Health API 백필을 호출한다.
 *  · 결과: { ok, status: 'accepted'|'duplicate'|'permission_denied'|'unauthorized'|'rate_limited'|'error', message, ... }
 */
function oneStepBackfillUrl(): string {
  const configured =
    process.env.ONESTEP_GARMIN_CONNECT_URL?.trim() || "https://onesteptc.com/api/garmin/connect";
  try {
    const url = new URL(configured);
    url.pathname = /\/garmin\/connect\/?$/.test(url.pathname)
      ? url.pathname.replace(/\/garmin\/connect\/?$/, "/garmin/backfill")
      : "/api/garmin/backfill";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return "https://onesteptc.com/api/garmin/backfill";
  }
}

export async function POST() {
  const auth = await requireSession();
  if (auth.error) return auth.error;

  const db = getDb();
  const { data: conn } = await db
    .from("crew_garmin_connections")
    .select("garmin_user_id")
    .eq("member_id", auth.session.member.id)
    .maybeSingle();
  if (!conn) {
    return jsonOk({
      status: "error",
      message: "가민 자동 연동이 되어 있지 않습니다. 먼저 가민 자동 연동을 해 주세요.",
    });
  }

  const url = new URL(oneStepBackfillUrl());
  url.searchParams.set("mode", "booster");
  url.searchParams.set("bm", auth.session.member.id);
  url.searchParams.set("bt", auth.session.member.garmin_link_token);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(50_000),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return jsonOk({
      status: typeof data.status === "string" ? data.status : "error",
      message: typeof data.message === "string" ? data.message : "",
      acceptedWindows: typeof data.acceptedWindows === "number" ? data.acceptedWindows : 0,
      totalWindows: typeof data.totalWindows === "number" ? data.totalWindows : 0,
      permissionRequired: typeof data.permissionRequired === "string" ? data.permissionRequired : null,
    });
  } catch (error) {
    console.error("[crewhub] garmin backfill proxy failed", error);
    return jsonOk({
      status: "error",
      message: "가민 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    });
  }
}
