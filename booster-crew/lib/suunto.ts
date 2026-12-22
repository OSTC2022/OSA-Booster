import { createHmac, timingSafeEqual } from "crypto";

import { listMembershipsForMember } from "@/lib/crew-memberships";
import { isoToKstDateKey, todayKstDateKey } from "@/lib/kst";
import {
  ACTIVITY_CATEGORIES,
  evaluateRules,
  isActivityCategory,
  resolveRules,
  round2,
  type ActivityCategory,
  type RuleConfig,
} from "@/lib/rules";
import { seasonDateKeys, seasonPhase, seasonWindow } from "@/lib/season";
import { getDb } from "@/lib/supabase";
import { resolveSiteUrl } from "@/lib/site-url";
import type { CrewSeasonEntryRow, CrewSeasonRow } from "@/lib/types";

/**
 * 순토(Suunto Cloud API) 자동 연동 — 공통 규격·헬퍼·웹훅 적재 엔진.
 *
 *   · OAuth  : https://cloudapi-oauth.suunto.com/oauth/authorize · /oauth/token (Basic client_id:client_secret)
 *   · API    : https://cloudapi.suunto.com/v2/workouts
 *              헤더 Authorization: Bearer <JWT> · Ocp-Apim-Subscription-Key: <SUBSCRIPTION_KEY>
 *   · Webhook: POST /api/suunto/webhook — X-HMAC-SHA256-Signature(본문 + SUUNTO_WEBHOOK_SECRET), 2초 내 200
 *              WORKOUT_CREATED → username 으로 crew_suunto_connections 조회 →
 *              대항전 대표 크루(is_competition_crew) 1곳의 crew_mileage_logs 에 러닝 자동 적재
 *              (중복 방지: source='suunto', external_id=workoutKey)
 *
 * ※ 마일리지 룰 엔진은 앱(lib/rules.ts) · 가민 브릿지(OneStep-Coach lib/garmin/booster-bridge.ts)와 동일한 규칙이다.
 *   파트너 승인 전에는 SUUNTO_CLIENT_ID / SUUNTO_CLIENT_SECRET / SUUNTO_SUBSCRIPTION_KEY 가 없어
 *   UI 는 "순토 자동 연동 준비 중 · 파트너 승인 후 활성화" 배지만 보여 준다.
 */

export const SUUNTO_AUTHORIZE_URL = "https://cloudapi-oauth.suunto.com/oauth/authorize";
export const SUUNTO_TOKEN_URL = "https://cloudapi-oauth.suunto.com/oauth/token";
export const SUUNTO_API_BASE = "https://cloudapi.suunto.com";
export const SUUNTO_CALLBACK_PATH = "/api/me/suunto/callback";
export const SUUNTO_WEBHOOK_PATH = "/api/suunto/webhook";
export const SUUNTO_STATE_COOKIE = "crew_suunto_state";
export const SUUNTO_STATE_MAX_AGE = 60 * 10; // OAuth 승인 왕복 10분

export type SuuntoConfig = {
  clientId: string;
  clientSecret: string;
  subscriptionKey: string;
  webhookSecret: string;
  /** SUUNTO_CLIENT_ID + CLIENT_SECRET + SUBSCRIPTION_KEY 모두 설정 — 파트너 승인 후 키가 들어오면 true */
  configured: boolean;
  webhookConfigured: boolean;
};

export function getSuuntoConfig(): SuuntoConfig {
  const clientId = process.env.SUUNTO_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.SUUNTO_CLIENT_SECRET?.trim() ?? "";
  const subscriptionKey = process.env.SUUNTO_SUBSCRIPTION_KEY?.trim() ?? "";
  const webhookSecret = process.env.SUUNTO_WEBHOOK_SECRET?.trim() ?? "";
  return {
    clientId,
    clientSecret,
    subscriptionKey,
    webhookSecret,
    configured: Boolean(clientId && clientSecret && subscriptionKey),
    webhookConfigured: Boolean(webhookSecret),
  };
}

/** 순토 OAuth Redirect URI — 공식 도메인 기준(로컬은 NEXT_PUBLIC_SITE_URL 사용). SUUNTO_REDIRECT_URI 로 덮어쓸 수 있다. */
export function suuntoRedirectUri(): string {
  const explicit = process.env.SUUNTO_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  return `${resolveSiteUrl().replace(/\/+$/, "")}${SUUNTO_CALLBACK_PATH}`;
}

export function buildSuuntoAuthorizeUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(SUUNTO_AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("state", input.state);
  return url.toString();
}

/** JWT payload(가운데 세그먼트 base64url) 디코드 — 서명 검증은 Suunto 서버 몫, 여기선 claim `user` 만 읽는다 */
export function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  try {
    const part = String(jwt ?? "").split(".")[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
    return json && typeof json === "object" ? (json as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** 토큰 응답에서 순토 앱 username 추출 — 최상위 `user` 또는 access_token JWT 의 custom claim `user` */
export function extractSuuntoUsername(tokenResponse: Record<string, unknown>): string | null {
  const direct = typeof tokenResponse.user === "string" ? tokenResponse.user.trim() : "";
  if (direct) return direct;
  const accessToken = typeof tokenResponse.access_token === "string" ? tokenResponse.access_token : "";
  if (!accessToken) return null;
  const payload = decodeJwtPayload(accessToken);
  const claim = payload && typeof payload.user === "string" ? payload.user.trim() : "";
  return claim || null;
}

export type SuuntoTokenResult =
  | {
      ok: true;
      accessToken: string;
      refreshToken: string | null;
      expiresIn: number;
      scope: string | null;
      username: string | null;
      raw: Record<string, unknown>;
    }
  | { ok: false; error: string; status?: number };

function basicAuth(clientId: string, clientSecret: string): string {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
}

/** authorization code → JWT access_token / refresh_token 교환 */
export async function exchangeSuuntoCode(code: string, redirectUri: string): Promise<SuuntoTokenResult> {
  const cfg = getSuuntoConfig();
  if (!cfg.clientId || !cfg.clientSecret) return { ok: false, error: "not_configured" };
  try {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
      code,
    });
    const res = await fetch(SUUNTO_TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: basicAuth(cfg.clientId, cfg.clientSecret),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: body.toString(),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || !json || typeof json.access_token !== "string" || !json.access_token) {
      console.error("[suunto] token exchange failed", res.status, json ?? "");
      return { ok: false, error: `token_exchange_failed_${res.status}`, status: res.status };
    }
    const expiresInRaw = Number(json.expires_in);
    return {
      ok: true,
      accessToken: json.access_token,
      refreshToken: typeof json.refresh_token === "string" ? json.refresh_token : null,
      expiresIn: Number.isFinite(expiresInRaw) && expiresInRaw > 0 ? Math.round(expiresInRaw) : 86_400,
      scope: typeof json.scope === "string" ? json.scope : null,
      username: extractSuuntoUsername(json),
      raw: json,
    };
  } catch (error) {
    console.error("[suunto] token exchange error", error instanceof Error ? error.message : error);
    return { ok: false, error: "token_exchange_error" };
  }
}

/** refresh_token → 새 access_token (필요 시 백필·워크아웃 조회용) */
export async function refreshSuuntoToken(refreshToken: string): Promise<SuuntoTokenResult> {
  const cfg = getSuuntoConfig();
  if (!cfg.clientId || !cfg.clientSecret) return { ok: false, error: "not_configured" };
  if (!refreshToken) return { ok: false, error: "missing_refresh_token" };
  try {
    const body = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken });
    const res = await fetch(SUUNTO_TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: basicAuth(cfg.clientId, cfg.clientSecret),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: body.toString(),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || !json || typeof json.access_token !== "string" || !json.access_token) {
      return { ok: false, error: `token_refresh_failed_${res.status}`, status: res.status };
    }
    const expiresInRaw = Number(json.expires_in);
    return {
      ok: true,
      accessToken: json.access_token,
      refreshToken: typeof json.refresh_token === "string" ? json.refresh_token : refreshToken,
      expiresIn: Number.isFinite(expiresInRaw) && expiresInRaw > 0 ? Math.round(expiresInRaw) : 86_400,
      scope: typeof json.scope === "string" ? json.scope : null,
      username: extractSuuntoUsername(json),
      raw: json,
    };
  } catch (error) {
    console.error("[suunto] token refresh error", error instanceof Error ? error.message : error);
    return { ok: false, error: "token_refresh_error" };
  }
}

/**
 * Integration API — 최근 워크아웃 목록 (GET /v2/workouts).
 * 헤더: Authorization: Bearer <JWT>, Ocp-Apim-Subscription-Key: <SUBSCRIPTION_KEY>.
 * (파트너 승인 후 과거 기록 백필에 사용할 수 있도록 규격대로 미리 준비해 둔다.)
 */
export async function fetchSuuntoWorkouts(
  accessToken: string,
  options: { since?: number; until?: number; limit?: number } = {},
): Promise<{ ok: true; workouts: Record<string, unknown>[] } | { ok: false; error: string; status?: number }> {
  const cfg = getSuuntoConfig();
  if (!cfg.subscriptionKey) return { ok: false, error: "not_configured" };
  try {
    const url = new URL(`${SUUNTO_API_BASE}/v2/workouts`);
    if (options.since) url.searchParams.set("since", String(options.since));
    if (options.until) url.searchParams.set("until", String(options.until));
    if (options.limit) url.searchParams.set("limit", String(options.limit));
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Ocp-Apim-Subscription-Key": cfg.subscriptionKey,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || !json) return { ok: false, error: `workouts_failed_${res.status}`, status: res.status };
    const payload = json.payload as unknown;
    const list: Record<string, unknown>[] = [];
    if (Array.isArray(payload)) {
      for (const item of payload) {
        if (!item || typeof item !== "object") continue;
        const obj = item as Record<string, unknown>;
        // STTResponse<Workout[]> 의 각 항목은 { workout: {...} } 또는 워크아웃 객체 자체일 수 있다
        const inner = obj.workout && typeof obj.workout === "object" ? (obj.workout as Record<string, unknown>) : obj;
        list.push(inner);
      }
    }
    return { ok: true, workouts: list };
  } catch (error) {
    console.error("[suunto] workouts fetch error", error instanceof Error ? error.message : error);
    return { ok: false, error: "workouts_error" };
  }
}

// ─────────────────────────────────────────────────────────────
// 웹훅 서명 검증
// ─────────────────────────────────────────────────────────────

export function computeSuuntoSignature(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

/** X-HMAC-SHA256-Signature — 요청 본문(그대로) + notification secret 의 HMAC-SHA256 hex */
export function verifySuuntoSignature(rawBody: string, signature: string | null | undefined, secret: string): boolean {
  const sig = String(signature ?? "").trim().toLowerCase();
  if (!sig || !/^[0-9a-f]{64}$/.test(sig) || !secret) return false;
  try {
    const expected = Buffer.from(computeSuuntoSignature(rawBody, secret), "hex");
    const actual = Buffer.from(sig, "hex");
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

// ─────────────────────────────────────────────────────────────
// 워크아웃 분류
// ─────────────────────────────────────────────────────────────

/**
 * 순토 activityId → 크루원 러닝 4분류.
 * 매핑: Suunto FIT activity id 문서(Activities.pdf, Suunto App column) 기준.
 *   2 Running · 22 Trail running(구) · 102 Trail running · 53 Treadmill
 *   59 Track and field · 103 Track running · 115 Vertical running
 */
const SUUNTO_RUNNING_ACTIVITY: Record<number, ActivityCategory> = {
  2: "OUTDOOR_RUN",
  22: "TRAIL_RUN",
  53: "TREADMILL_RUN",
  59: "TRACK_RUN",
  102: "TRAIL_RUN",
  103: "TRACK_RUN",
  115: "OUTDOOR_RUN",
};

export function classifySuuntoActivity(activityId: unknown, workoutName?: string | null): ActivityCategory | null {
  const id = Number(activityId);
  const hasId = activityId !== null && activityId !== undefined && activityId !== "" && Number.isFinite(id) && id > 0;
  if (hasId) return SUUNTO_RUNNING_ACTIVITY[id] ?? null;
  // activityId 가 없을 때만 워크아웃 이름 키워드로 보조 판별
  const name = String(workoutName ?? "").toUpperCase();
  if (!name) return null;
  if (/TREADMILL|트레드밀/.test(name)) return "TREADMILL_RUN";
  if (/TRAIL|트레일/.test(name)) return "TRAIL_RUN";
  if (/TRACK|트랙/.test(name)) return "TRACK_RUN";
  if (/\bRUN\b|RUNNING|러닝|달리기/.test(name) && !/WALK|BIKE|CYCLE|SWIM|걷기|수영|사이클/.test(name)) return "OUTDOOR_RUN";
  return null;
}

// ─────────────────────────────────────────────────────────────
// 웹훅 WORKOUT_CREATED → crew_mileage_logs 적재
// ─────────────────────────────────────────────────────────────

export type SuuntoWorkoutPayload = {
  workoutKey?: unknown;
  key?: unknown;
  workoutId?: unknown;
  activityId?: unknown;
  workoutName?: unknown;
  name?: unknown;
  description?: unknown;
  startTime?: unknown;
  stopTime?: unknown;
  totalTime?: unknown;
  totalDistance?: unknown;
  timeOffsetInMinutes?: unknown;
  hrdata?: unknown;
  [k: string]: unknown;
};

export type SuuntoWebhookPayload = {
  type?: unknown;
  username?: unknown;
  workout?: SuuntoWorkoutPayload;
  gear?: unknown;
  [k: string]: unknown;
};

export type SuuntoConnectionRow = {
  id: string;
  member_id: string;
  suunto_username: string;
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
  scope: string | null;
  connected_at: string;
  last_synced_at: string | null;
};

export type SuuntoApplyResult = {
  /** username 이 크루원과 연결돼 있는지 */
  known: boolean;
  /** crew_mileage_logs 에 실제로 마일리지 인정 기록으로 적재됐는지 */
  applied: boolean;
  creditedKm?: number;
  skipped?: string;
};

const DEFAULT_CREW_RULES: RuleConfig = {
  allowedTypes: [...ACTIVITY_CATEGORIES],
  minDistanceKm: 1,
  dailyMaxKm: 20,
  weekendBonusMultiplier: 1.2,
};

function suuntoEpochMs(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  // 웹훅 예시(startTime: 1702729200000)는 밀리초, API 문서는 초 단위일 수 있어 둘 다 처리
  return n > 1e12 ? n : n * 1000;
}

async function findSuuntoConnectionByUsername(username: string): Promise<SuuntoConnectionRow | null> {
  const db = getDb();
  const { data, error } = await db
    .from("crew_suunto_connections")
    .select("*")
    .eq("suunto_username", username)
    .maybeSingle();
  if (error) {
    console.error("[suunto] connection lookup failed", error.code ?? "", error.message ?? "");
    return null;
  }
  return (data as SuuntoConnectionRow | null) ?? null;
}

/** 지금(now) 진행 중인 시즌 중 활동 시각·날짜가 시즌 기간 안에 들어오는 시즌 한 곳 */
function pickActiveSeasonForSuunto(
  seasons: CrewSeasonRow[],
  dateKey: string,
  activityAt: Date | null,
  now: Date,
): CrewSeasonRow | null {
  for (const season of seasons) {
    if (seasonPhase(season, now) !== "active") continue;
    const { startsAt, endsAt } = seasonWindow(season);
    if (activityAt && (activityAt.getTime() < startsAt.getTime() || activityAt.getTime() >= endsAt.getTime())) {
      continue;
    }
    const { startKey, endKey } = seasonDateKeys(season);
    if (dateKey >= startKey && dateKey <= endKey) return season;
  }
  return null;
}

async function getSuuntoSeasonEntry(seasonId: string, crewId: string): Promise<CrewSeasonEntryRow | null> {
  const db = getDb();
  const { data } = await db
    .from("crew_season_entries")
    .select("*")
    .eq("season_id", seasonId)
    .eq("crew_id", crewId)
    .maybeSingle();
  return (data as CrewSeasonEntryRow | null) ?? null;
}

/**
 * 순토 WORKOUT_CREATED 워크아웃 1건을 크루원 기록으로 적재.
 *  · username → crew_suunto_connections → 회원
 *  · 대항전·챌린지 실적은 대항전 대표 크루(is_competition_crew) 1곳에만 적재(이중 집계 방지)
 *  · 러닝 계열(activityId)만 적재, 룰 미달·일일 상한 초과는 mileage_counted=false 로 훈련 분석용만 남긴다
 *  · 중복 방지: source='suunto' + external_id=workoutKey (UNIQUE)
 */
export async function applySuuntoWorkoutToCrew(
  input: SuuntoWebhookPayload,
  now: Date = new Date(),
): Promise<SuuntoApplyResult> {
  const username = typeof input.username === "string" ? input.username.trim() : "";
  if (!username) return { known: false, applied: false, skipped: "missing_username" };

  const connection = await findSuuntoConnectionByUsername(username);
  if (!connection) return { known: false, applied: false, skipped: "unknown_user" };

  const db = getDb();
  const workout: SuuntoWorkoutPayload = (input.workout && typeof input.workout === "object" ? input.workout : {}) as SuuntoWorkoutPayload;
  const workoutKey = String(workout.workoutKey ?? workout.key ?? "").trim();
  if (!workoutKey) return { known: true, applied: false, skipped: "missing_workout_key" };

  const workoutName =
    String(workout.workoutName ?? workout.name ?? workout.description ?? "").trim() || "Suunto Run";
  const category = classifySuuntoActivity(workout.activityId, workoutName);
  if (!category) return { known: true, applied: false, skipped: "not_running" };

  const distanceMeters = Number(workout.totalDistance);
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) {
    return { known: true, applied: false, skipped: "distance_missing" };
  }
  const distanceKm = round2(distanceMeters / 1000);
  if (distanceKm <= 0) return { known: true, applied: false, skipped: "distance_too_small" };

  const startMs = suuntoEpochMs(workout.startTime);
  const stopMs = suuntoEpochMs(workout.stopTime);
  const totalTimeSec = Number(workout.totalTime);
  const durationSec = Number.isFinite(totalTimeSec) && totalTimeSec > 0
    ? Math.round(totalTimeSec)
    : startMs && stopMs && stopMs > startMs
      ? Math.round((stopMs - startMs) / 1000)
      : null;

  const today = todayKstDateKey(now);
  let activityDate = startMs ? isoToKstDateKey(new Date(startMs).toISOString()) : null;
  if (!activityDate) activityDate = today;
  if (activityDate > today) activityDate = today;
  const activityAt = startMs ? new Date(startMs) : null;

  // 2차 배치 — 서로 독립인 조회를 한 번에: 회원 · 소속(다중 크루) · 시즌 전체 · 중복 확인
  //  (Suunto 는 2초 내 2XX 응답을 요구하므로 DB 왕복을 최소화한다.)
  const [memberRes, memberships, seasonsRes, dupRes] = await Promise.all([
    db.from("crew_members").select("id, crew_id, team_id, name, join_status").eq("id", connection.member_id).maybeSingle(),
    listMembershipsForMember(connection.member_id),
    db.from("crew_seasons").select("*").order("start_date", { ascending: false }),
    db.from("crew_mileage_logs").select("id").eq("source", "suunto").eq("external_id", workoutKey).maybeSingle(),
  ]);

  const memberData = memberRes.data as { id: string; crew_id: string | null; team_id: string | null; name: string; join_status: string | null } | null;
  if (!memberData) return { known: false, applied: false, skipped: "member_not_found" };
  const member = memberData;
  if (dupRes.data) return { known: true, applied: false, skipped: "duplicate" };

  // 대항전·챌린지 실적은 회원당 '대항전 대표 크루(is_competition_crew)' 1곳에만 적재 (이중 집계 방지)
  let competitionCrewId: string | null = null;
  let competitionTeamId: string | null = null;
  if (memberships.length > 0) {
    const comp =
      memberships.find((m) => m.is_competition_crew && (m.join_status ?? "approved") === "approved") ??
      memberships.find((m) => m.is_primary && (m.join_status ?? "approved") === "approved");
    if (comp) {
      competitionCrewId = comp.crew_id;
      competitionTeamId = comp.team_id ?? null;
    }
  } else if ((member.join_status ?? "approved") === "approved") {
    // 마이그레이션 전(crew_memberships 없음) 폴백 — 주 크루가 유일한 소속 정보
    competitionCrewId = member.crew_id ?? null;
    competitionTeamId = member.team_id ?? null;
  }
  if (!competitionCrewId) return { known: true, applied: false, skipped: "no_crew" };

  // 대항전 시즌 매칭 — 지금 진행 중(active)이고 활동 시각·날짜가 시즌 기간 안일 때만 season_id 를 붙인다.
  // 시즌이 시작 전·종료 후여도 활동 로그 적재(개인 월간 마일리지)는 막지 않는다.
  const seasons = (seasonsRes.data as CrewSeasonRow[] | null) ?? [];
  const season = pickActiveSeasonForSuunto(seasons, activityDate, activityAt, now);
  const latestSeason = seasons[0] ?? null;
  const ruleSeason = season ?? latestSeason;

  // 3차 배치 — 시즌 참전 정보(크루 오버라이드) + 같은 날 이미 인정된 거리(일일 상한)
  const [entry, todayLogsRes] = await Promise.all([
    ruleSeason ? getSuuntoSeasonEntry(ruleSeason.id, competitionCrewId) : Promise.resolve(null),
    db
      .from("crew_mileage_logs")
      .select("credited_km")
      .eq("member_id", member.id)
      .eq("activity_date", activityDate)
      .eq("mileage_counted", true),
  ]);
  const inSeason = Boolean(season && entry);
  const rules: RuleConfig = ruleSeason ? resolveRules(ruleSeason, entry) : DEFAULT_CREW_RULES;
  const creditedSoFarKm = ((todayLogsRes.data as { credited_km: number | string }[] | null) ?? []).reduce(
    (sum, row) => sum + Number(row.credited_km ?? 0),
    0,
  );

  const evaluation = evaluateRules({
    category,
    distanceKm,
    dateKey: activityDate,
    rules,
    creditedSoFarKm,
  });

  const ruleNote = evaluation.accepted
    ? [evaluation.note, inSeason ? null : "월간 마일리지 반영"].filter(Boolean).join(" · ") || null
    : `${evaluation.reason ?? "룰 미달"} · 훈련 분석용`;

  const row = {
    crew_id: competitionCrewId,
    member_id: member.id,
    season_id: inSeason ? (season?.id ?? null) : null,
    team_id: competitionTeamId,
    activity_date: activityDate,
    distance_km: distanceKm,
    credited_km: evaluation.accepted ? evaluation.creditedKm : 0,
    duration_seconds: durationSec,
    activity_type: category,
    raw_activity_type: workout.activityId !== undefined && workout.activityId !== null ? `suunto:${String(workout.activityId)}` : null,
    memo: workoutName.slice(0, 120),
    source: "suunto",
    external_id: workoutKey,
    verification_status: "suunto_verified",
    rule_note: ruleNote,
    raw_payload: input as unknown as Record<string, unknown>,
    mileage_counted: evaluation.accepted,
  };

  // 마지막 동기화 시각 갱신은 insert 와 병렬로 (실패해도 적재 결과에는 영향 없음)
  const nowIso = now.toISOString();
  const [{ error: insertError }] = await Promise.all([
    db.from("crew_mileage_logs").insert(row),
    db
      .from("crew_suunto_connections")
      .update({ last_synced_at: nowIso, updated_at: nowIso })
      .eq("id", connection.id),
  ]);
  if (insertError) {
    if (insertError.code === "23505") {
      return { known: true, applied: false, skipped: "duplicate" };
    }
    throw new Error(insertError.message);
  }

  if (!evaluation.accepted) {
    console.info("[suunto] rule skip", {
      workoutKey,
      memberId: member.id,
      reason: evaluation.reason,
    });
    return { known: true, applied: false, creditedKm: 0, skipped: evaluation.reason ?? "rule_rejected" };
  }
  return { known: true, applied: true, creditedKm: evaluation.creditedKm };
}

export type { ActivityCategory };
export { isActivityCategory };
