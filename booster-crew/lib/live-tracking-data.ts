/**
 * 크루원(CrewOne) 대회 라이브 트래킹 — 서버 데이터 로더 · 권한 검증
 *  · live_* 테이블은 서버(service role)에서만 접근한다.
 *  · 쓰기 권한: 방 생성/수정/삭제·러너 관리 = 방장(created_by) · 해당 크루 운영진(owner/manager) · 플랫폼 관리자
 *               구간 통과 기록 = 방장·운영진·관리자 또는 러너 본인(member_id 일치)
 *               응원 등록 = 비로그인 포함 누구나(API 에서 길이·중복 검증)
 */

import { randomBytes } from "crypto";

import { isPlatformAdmin, sessionMemberForCrew, type SessionContext } from "@/lib/auth";
import { todayKstDateKey } from "@/lib/kst";
import {
  LIVE_MAX_CHEERS_RETURNED,
  LIVE_RUNNER_COLORS,
  isUuid,
  normalizeCoursePoints,
  normalizeLiveRoomStatus,
  normalizeSplitSource,
  normalizeStartTime,
  type CoursePoint,
  type LiveCheer,
  type LiveRaceOption,
  type LiveRoom,
  type LiveRoomBundle,
  type LiveRoomListItem,
  type LiveRunner,
  type LiveSplit,
} from "@/lib/live-tracking";
import { getDb } from "@/lib/supabase";

type RawRow = Record<string, unknown>;

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : value == null ? fallback : String(value);
}

function asNumber(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function normalizeLiveRoomRow(raw: RawRow): LiveRoom {
  const distance = asNumber(raw.distance_km, 0);
  const rawCourse = raw.course_gpx_json;
  const course: CoursePoint[] | null = normalizeCoursePoints(rawCourse);
  return {
    id: asString(raw.id),
    race_id: raw.race_id ? asString(raw.race_id) : null,
    crew_id: raw.crew_id ? asString(raw.crew_id) : null,
    title: asString(raw.title),
    race_date: asString(raw.race_date).slice(0, 10),
    start_time: normalizeStartTime(raw.start_time),
    distance_km: Math.round(distance * 10000) / 10000,
    status: normalizeLiveRoomStatus(raw.status),
    course_gpx_json: course,
    share_code: asString(raw.share_code),
    official_results_url: raw.official_results_url ? asString(raw.official_results_url) : null,
    created_by: raw.created_by ? asString(raw.created_by) : null,
    created_at: asString(raw.created_at),
    updated_at: raw.updated_at ? asString(raw.updated_at) : null,
  };
}

export function normalizeLiveRunnerRow(raw: RawRow): LiveRunner {
  const pace = raw.target_pace_sec_per_km;
  return {
    id: asString(raw.id),
    room_id: asString(raw.room_id),
    member_id: raw.member_id ? asString(raw.member_id) : null,
    display_name: asString(raw.display_name),
    bib_number: asString(raw.bib_number),
    target_pace_sec_per_km: pace == null ? null : Math.round(asNumber(pace, 0)) || null,
    start_offset_sec: Math.max(0, Math.round(asNumber(raw.start_offset_sec, 0))),
    color: /^#[0-9a-fA-F]{6}$/.test(asString(raw.color)) ? asString(raw.color) : LIVE_RUNNER_COLORS[0],
    created_at: asString(raw.created_at),
  };
}

export function normalizeLiveSplitRow(raw: RawRow): LiveSplit {
  return {
    id: asString(raw.id),
    runner_id: asString(raw.runner_id),
    checkpoint_km: Math.round(asNumber(raw.checkpoint_km, 0) * 100) / 100,
    passed_at: asString(raw.passed_at),
    source: normalizeSplitSource(raw.source),
    note: raw.note ? asString(raw.note) : null,
    created_at: asString(raw.created_at),
  };
}

export function normalizeLiveCheerRow(raw: RawRow): LiveCheer {
  return {
    id: asString(raw.id),
    room_id: asString(raw.room_id),
    runner_id: raw.runner_id ? asString(raw.runner_id) : null,
    author_name: asString(raw.author_name),
    message: raw.message == null ? null : asString(raw.message),
    emoji: raw.emoji == null ? null : asString(raw.emoji),
    created_at: asString(raw.created_at),
  };
}

/** 방 키 — UUID(내부 id) 또는 공유 코드(share_code) 모두 허용 */
export async function resolveLiveRoom(key: string): Promise<LiveRoom | null> {
  const trimmed = (key ?? "").trim();
  if (!trimmed) return null;
  const db = getDb();
  if (isUuid(trimmed)) {
    const { data, error } = await db.from("live_rooms").select("*").eq("id", trimmed).maybeSingle();
    if (error) {
      console.error("[live-tracking] resolveLiveRoom id", error.message);
      return null;
    }
    if (data) return normalizeLiveRoomRow(data as RawRow);
  }
  const code = trimmed.toLowerCase();
  if (!/^[a-z0-9]{4,16}$/.test(code)) return null;
  const { data, error } = await db.from("live_rooms").select("*").eq("share_code", code).maybeSingle();
  if (error) {
    console.error("[live-tracking] resolveLiveRoom share_code", error.message);
    return null;
  }
  return data ? normalizeLiveRoomRow(data as RawRow) : null;
}

export async function loadLiveRoomBundleByRoom(room: LiveRoom): Promise<LiveRoomBundle> {
  const db = getDb();
  const { data: runnerRows } = await db
    .from("live_runners")
    .select("*")
    .eq("room_id", room.id)
    .order("created_at", { ascending: true });
  const runners = ((runnerRows ?? []) as RawRow[]).map(normalizeLiveRunnerRow);
  const runnerIds = runners.map((r) => r.id);

  let splits: LiveSplit[] = [];
  if (runnerIds.length > 0) {
    const { data: splitRows } = await db
      .from("live_splits")
      .select("*")
      .in("runner_id", runnerIds)
      .order("checkpoint_km", { ascending: true });
    splits = ((splitRows ?? []) as RawRow[]).map(normalizeLiveSplitRow);
  }

  const { data: cheerRows } = await db
    .from("live_cheers")
    .select("*")
    .eq("room_id", room.id)
    .order("created_at", { ascending: false })
    .limit(LIVE_MAX_CHEERS_RETURNED);
  const cheers = ((cheerRows ?? []) as RawRow[]).map(normalizeLiveCheerRow);

  return { room, runners, splits, cheers };
}

export async function loadLiveRoomBundle(key: string): Promise<LiveRoomBundle | null> {
  const room = await resolveLiveRoom(key);
  if (!room) return null;
  return loadLiveRoomBundleByRoom(room);
}

/** 목록 정렬 — LIVE 먼저, 예정(가까운 순), 지난 예정, 종료 */
function roomSortRank(room: LiveRoom, todayKey: string): number {
  if (room.status === "live") return 0;
  if (room.status === "ended") return 3;
  return room.race_date >= todayKey ? 1 : 2;
}

export async function loadLiveRoomList(): Promise<LiveRoomListItem[]> {
  const db = getDb();
  const todayKey = todayKstDateKey();
  const { data, error } = await db
    .from("live_rooms")
    .select("*")
    .order("race_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    console.error("[live-tracking] loadLiveRoomList", error.message);
    return [];
  }
  const rooms = ((data ?? []) as RawRow[]).map(normalizeLiveRoomRow);
  if (rooms.length === 0) return [];
  const roomIds = rooms.map((r) => r.id);

  const raceIds = [...new Set(rooms.map((r) => r.race_id).filter((id): id is string => Boolean(id)))];
  const [runnersRes, cheersRes, racesRes] = await Promise.all([
    db.from("live_runners").select("room_id").in("room_id", roomIds),
    db.from("live_cheers").select("room_id").in("room_id", roomIds),
    raceIds.length > 0
      ? db.from("crew_shared_marathons").select("id, region, location_label").in("id", raceIds)
      : Promise.resolve({ data: [] as RawRow[], error: null }),
  ]);
  const raceById = new Map<string, { region: string | null; location: string | null }>();
  for (const row of ((racesRes.data ?? []) as RawRow[])) {
    const id = asString(row.id);
    if (!id) continue;
    raceById.set(id, {
      region: row.region ? asString(row.region).trim() || null : null,
      location: row.location_label ? asString(row.location_label).trim() || null : null,
    });
  }
  const runnerCounts = new Map<string, number>();
  for (const row of (runnersRes.data ?? []) as { room_id: string }[]) {
    runnerCounts.set(row.room_id, (runnerCounts.get(row.room_id) ?? 0) + 1);
  }
  const cheerCounts = new Map<string, number>();
  for (const row of (cheersRes.data ?? []) as { room_id: string }[]) {
    cheerCounts.set(row.room_id, (cheerCounts.get(row.room_id) ?? 0) + 1);
  }

  rooms.sort((a, b) => {
    const ra = roomSortRank(a, todayKey);
    const rb = roomSortRank(b, todayKey);
    if (ra !== rb) return ra - rb;
    if (ra === 2 || ra === 3) return b.race_date.localeCompare(a.race_date);
    if (a.race_date !== b.race_date) return a.race_date.localeCompare(b.race_date);
    return b.created_at.localeCompare(a.created_at);
  });

  return rooms.map((room) => {
    const race = room.race_id ? raceById.get(room.race_id) ?? null : null;
    return {
      room,
      runnerCount: runnerCounts.get(room.id) ?? 0,
      cheerCount: cheerCounts.get(room.id) ?? 0,
      raceRegion: race?.region ?? null,
      raceLocation: race?.location ?? null,
    };
  });
}

/** 응원방 만들기 드롭다운용 — 오늘 이후 기존 대회 일정(최대 60개) */
export async function loadUpcomingSharedMarathons(): Promise<LiveRaceOption[]> {
  const db = getDb();
  const todayKey = todayKstDateKey();
  const { data, error } = await db
    .from("crew_shared_marathons")
    .select("id, title, event_date, distances, location_label")
    .eq("is_hidden", false)
    .gte("event_date", todayKey)
    .order("event_date", { ascending: true })
    .limit(60);
  if (error) {
    console.error("[live-tracking] loadUpcomingSharedMarathons", error.message);
    return [];
  }
  return ((data ?? []) as RawRow[]).map((row) => ({
    id: asString(row.id),
    title: asString(row.title),
    eventDate: asString(row.event_date).slice(0, 10),
    distances: Array.isArray(row.distances) ? (row.distances as unknown[]).map((d) => String(d ?? "")).filter(Boolean) : [],
    locationLabel: row.location_label ? asString(row.location_label) : null,
  }));
}

/** 방장(등록자) · 해당 크루 운영진(owner/manager) · 플랫폼 관리자만 방을 관리할 수 있다 */
export function canManageLiveRoom(session: SessionContext | null | undefined, room: Pick<LiveRoom, "created_by" | "crew_id">): boolean {
  if (!session) return false;
  if (isPlatformAdmin(session.member)) return true;
  if (room.created_by && room.created_by === session.member.id) return true;
  if (room.crew_id) {
    const scoped = sessionMemberForCrew(session, room.crew_id);
    if (
      scoped &&
      (scoped.membership.joinStatus ?? "approved") === "approved" &&
      (scoped.membership.role === "owner" || scoped.membership.role === "manager")
    ) {
      return true;
    }
  }
  return false;
}

/** 구간 통과 기록 입력 — 방장·크루 운영진·관리자, 또는 러너 본인(member_id 일치) */
export function canRecordRunnerSplit(
  session: SessionContext | null | undefined,
  room: Pick<LiveRoom, "created_by" | "crew_id">,
  runner: Pick<LiveRunner, "member_id">,
): boolean {
  if (!session) return false;
  if (runner.member_id && runner.member_id === session.member.id) return true;
  return canManageLiveRoom(session, room);
}

/** 공유 코드 — 소문자+숫자 8자(헷갈리는 0·o·1·l·i 제외) */
export function generateShareCode(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(8);
  let code = "";
  for (let i = 0; i < 8; i++) code += alphabet[bytes[i] % alphabet.length];
  return code;
}

/** 현재 시각(epoch ms) — 서버 컴포넌트에서 초기 렌더 기준 시각으로 넘길 때 사용 */
export function liveNowMs(): number {
  return Date.now();
}

/** 러너 색상 — 기존 러너가 안 쓰는 팔레트 색 우선 */
export function pickRunnerColor(existing: Pick<LiveRunner, "color">[]): string {
  const used = new Set(existing.map((r) => r.color.toLowerCase()));
  for (const color of LIVE_RUNNER_COLORS) {
    if (!used.has(color.toLowerCase())) return color;
  }
  return LIVE_RUNNER_COLORS[existing.length % LIVE_RUNNER_COLORS.length];
}
