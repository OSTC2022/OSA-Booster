import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isDateKey } from "@/lib/kst";
import {
  LIVE_PUBLIC_CACHE_CONTROL,
  isUuid,
  normalizeCoursePoints,
  normalizeDistanceKm,
  normalizeStartTime,
  type CoursePoint,
  type LiveRoomStatus,
} from "@/lib/live-tracking";
import { enforceRateLimit } from "@/lib/rate-limit";
import { generateShareCode, loadLiveRoomList, normalizeLiveRoomRow } from "@/lib/live-tracking-data";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

function cleanOfficialUrl(value: unknown): { ok: true; url: string | null } | { ok: false } {
  const raw = str(value);
  if (!raw) return { ok: true, url: null };
  if (raw.length > 500) return { ok: false };
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return { ok: false };
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false };
  }
}

/** 라이브 트래킹 응원방 목록 (공개 — 로그인·개인 데이터 없음 → CDN 엣지 3초 캐시) */
export async function GET() {
  const rooms = await loadLiveRoomList();
  const response = jsonOk({ rooms });
  response.headers.set("Cache-Control", LIVE_PUBLIC_CACHE_CONTROL);
  return response;
}

/** 새 응원방 만들기 — 로그인한 회원이면 누구나 */
export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, "live:create-room");
  if (limited) return limited;
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { session } = auth;

  const body = await readJsonBody(request);
  const title = str(body.title);
  if (title.length < 2 || title.length > 80) return jsonError("대회명을 2~80자로 입력해 주세요.");

  const raceDate = str(body.raceDate);
  if (!isDateKey(raceDate)) return jsonError("대회 날짜를 선택해 주세요.");

  const startTimeRaw = str(body.startTime);
  if (startTimeRaw && !/^([01]?\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(startTimeRaw)) {
    return jsonError("출발 시각을 HH:MM 형식으로 입력해 주세요.");
  }
  const startTime = normalizeStartTime(startTimeRaw || "09:00");

  const distanceKm = normalizeDistanceKm(body.distanceKm);
  if (distanceKm == null || distanceKm < 0.5) return jsonError("거리를 입력해 주세요(0.5~500km).");

  const urlCheck = cleanOfficialUrl(body.officialResultsUrl);
  if (!urlCheck.ok) return jsonError("공식 기록 조회 URL은 http(s) 주소로 입력해 주세요.");

  let coursePoints: CoursePoint[] | null = null;
  if (body.courseGpxJson != null) {
    coursePoints = normalizeCoursePoints(body.courseGpxJson);
    if (!coursePoints) return jsonError("코스 좌표 형식이 올바르지 않습니다. GPX 파일을 다시 올려 주세요.");
  }

  const db = getDb();
  let raceId: string | null = null;
  const raceIdRaw = str(body.raceId);
  if (raceIdRaw) {
    if (!isUuid(raceIdRaw)) return jsonError("연결할 대회 일정을 찾을 수 없습니다.");
    const { data: race } = await db.from("crew_shared_marathons").select("id").eq("id", raceIdRaw).maybeSingle();
    if (!race) return jsonError("연결할 대회 일정을 찾을 수 없습니다.");
    raceId = raceIdRaw;
  }

  const insertBase = {
    race_id: raceId,
    crew_id: session.crew?.id ?? null,
    title,
    race_date: raceDate,
    start_time: startTime,
    distance_km: distanceKm,
    status: "upcoming" as LiveRoomStatus,
    course_gpx_json: coursePoints,
    official_results_url: urlCheck.url,
    created_by: session.member.id,
  };

  for (let attempt = 0; attempt < 6; attempt++) {
    const shareCode = generateShareCode();
    const { data, error } = await db
      .from("live_rooms")
      .insert({ ...insertBase, share_code: shareCode })
      .select("*")
      .single();
    if (!error && data) {
      return jsonOk({ room: normalizeLiveRoomRow(data as Record<string, unknown>) }, 201);
    }
    // 23505 = share_code 충돌 → 새 코드로 재시도
    if (error && error.code !== "23505") {
      console.error("[live-tracking] create room", error.message);
      return jsonError("응원방을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
    }
  }
  return jsonError("공유 코드를 만들지 못했습니다. 다시 시도해 주세요.", 500);
}
