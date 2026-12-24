import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isDateKey } from "@/lib/kst";
import {
  LIVE_FRESH_CACHE_CONTROL,
  LIVE_PUBLIC_CACHE_CONTROL,
  LIVE_ROOM_STATUSES,
  isUuid,
  normalizeCoursePoints,
  normalizeDistanceKm,
  normalizeLiveRoomStatus,
  normalizeStartTime,
  type LiveRoomStatus,
} from "@/lib/live-tracking";
import {
  canManageLiveRoom,
  loadLiveRoomBundleByRoom,
  normalizeLiveRoomRow,
  resolveLiveRoom,
} from "@/lib/live-tracking-data";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ key: string }> };

/** 응원방 전체 상태 (공개 — share_code 또는 id) — 15초 폴링·비로그인 공유 링크 조회에 사용 */
export async function GET(request: Request, { params }: RouteContext) {
  const { key } = await params;
  const room = await resolveLiveRoom(key);
  if (!room) return jsonError("응원방을 찾을 수 없습니다.", 404);
  const bundle = await loadLiveRoomBundleByRoom(room);
  const response = jsonOk({ bundle });
  // 공개 응원방 상태(로그인·개인 데이터 없음) → CDN 엣지 3초 캐시.
  // 방장이 배번·통과 기록을 등록한 직후 클라이언트는 ?fresh=1 로 캐시를 건너뛰고 바로 최신 상태를 읽는다.
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  response.headers.set("Cache-Control", fresh ? LIVE_FRESH_CACHE_CONTROL : LIVE_PUBLIC_CACHE_CONTROL);
  return response;
}

/** 방 설정 변경 — 방장(등록자)·해당 크루 운영진·플랫폼 관리자만 */
export async function PATCH(request: Request, { params }: RouteContext) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { key } = await params;
  const room = await resolveLiveRoom(key);
  if (!room) return jsonError("응원방을 찾을 수 없습니다.", 404);
  if (!canManageLiveRoom(auth.session, room)) return jsonError("방 설정을 변경할 권한이 없습니다.", 403);

  const body = await readJsonBody(request);
  const has = (field: string) => Object.prototype.hasOwnProperty.call(body, field);
  const update: Record<string, unknown> = {};

  if (has("title")) {
    const title = str(body.title);
    if (title.length < 2 || title.length > 80) return jsonError("대회명을 2~80자로 입력해 주세요.");
    update.title = title;
  }
  if (has("raceDate")) {
    const raceDate = str(body.raceDate);
    if (!isDateKey(raceDate)) return jsonError("대회 날짜를 선택해 주세요.");
    update.race_date = raceDate;
  }
  if (has("startTime")) {
    const raw = str(body.startTime);
    if (!/^([01]?\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(raw)) return jsonError("출발 시각을 HH:MM 형식으로 입력해 주세요.");
    update.start_time = normalizeStartTime(raw);
  }
  if (has("distanceKm")) {
    const distanceKm = normalizeDistanceKm(body.distanceKm);
    if (distanceKm == null || distanceKm < 0.5) return jsonError("거리를 입력해 주세요(0.5~500km).");
    update.distance_km = distanceKm;
  }
  if (has("status")) {
    const status = str(body.status) as LiveRoomStatus;
    if (!LIVE_ROOM_STATUSES.includes(status)) return jsonError("상태 값이 올바르지 않습니다.");
    update.status = normalizeLiveRoomStatus(status);
  }
  if (has("courseGpxJson")) {
    if (body.courseGpxJson == null) {
      update.course_gpx_json = null;
    } else {
      const points = normalizeCoursePoints(body.courseGpxJson);
      if (!points) return jsonError("코스 좌표 형식이 올바르지 않습니다. GPX 파일을 다시 올려 주세요.");
      update.course_gpx_json = points;
    }
  }
  if (has("officialResultsUrl")) {
    const raw = str(body.officialResultsUrl);
    if (!raw) {
      update.official_results_url = null;
    } else {
      try {
        const parsed = new URL(raw);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return jsonError("공식 기록 조회 URL은 http(s) 주소로 입력해 주세요.");
        update.official_results_url = parsed.toString();
      } catch {
        return jsonError("공식 기록 조회 URL은 http(s) 주소로 입력해 주세요.");
      }
    }
  }
  if (has("raceId")) {
    const raw = str(body.raceId);
    if (!raw) {
      update.race_id = null;
    } else {
      if (!isUuid(raw)) return jsonError("연결할 대회 일정을 찾을 수 없습니다.");
      const { data: race } = await getDb().from("crew_shared_marathons").select("id").eq("id", raw).maybeSingle();
      if (!race) return jsonError("연결할 대회 일정을 찾을 수 없습니다.");
      update.race_id = raw;
    }
  }

  if (Object.keys(update).length === 0) return jsonError("변경할 내용이 없습니다.");
  update.updated_at = new Date().toISOString();

  const { data, error } = await getDb().from("live_rooms").update(update).eq("id", room.id).select("*").single();
  if (error || !data) {
    console.error("[live-tracking] update room", error?.message);
    return jsonError("방 설정을 저장하지 못했습니다.", 500);
  }
  return jsonOk({ room: normalizeLiveRoomRow(data as Record<string, unknown>) });
}

/** 응원방 삭제(러너·통과 기록·응원 모두 함께 삭제) — 방장·크루 운영진·플랫폼 관리자만 */
export async function DELETE(_request: Request, { params }: RouteContext) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { key } = await params;
  const room = await resolveLiveRoom(key);
  if (!room) return jsonError("응원방을 찾을 수 없습니다.", 404);
  if (!canManageLiveRoom(auth.session, room)) return jsonError("응원방을 삭제할 권한이 없습니다.", 403);

  const { error } = await getDb().from("live_rooms").delete().eq("id", room.id);
  if (error) {
    console.error("[live-tracking] delete room", error.message);
    return jsonError("응원방을 삭제하지 못했습니다.", 500);
  }
  return jsonOk({ deleted: true });
}
