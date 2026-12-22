import { timingSafeEqual } from "crypto";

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
 * 코로스(COROS Open API · Partner API) 자동 연동 — 공통 규격·헬퍼·웹훅 적재 엔진.
 *
 * 공식 문서: COROS API Reference V2.1.1 (Updated September 2026, V2.0.6 본문) —
 *   · 운영 도메인 https://open.coros.com (테스트 https://opentest.coros.com)
 *   · OAuth  : GET  https://open.coros.com/oauth2/authorize?client_id=&redirect_uri=&state=&response_type=code
 *              → redirect_uri?code=CODE&state=STATE (거부 시 code 없이 state만)
 *              POST https://open.coros.com/oauth2/accesstoken (application/x-www-form-urlencoded)
 *                   client_id · client_secret · code · redirect_uri · grant_type=authorization_code
 *                   → { access_token, refresh_token, expires_in(기본 30일), openId }
 *              POST https://open.coros.com/oauth2/refresh-token — refresh_token 은 만료 없음,
 *                   호출하면 현재 accessToken 유효기간을 30일 연장(새 토큰을 주지 않고 result/message 만 반환)
 *              POST https://open.coros.com/oauth2/deauthorize?token=<accessToken> — 토큰·리프레시 토큰 무효화
 *   · API    : GET  https://open.coros.com/v2/coros/sport/list?token=&openId=&startDate=YYYYMMDD&endDate=YYYYMMDD
 *                   (1회 최대 30일, 오늘로부터 3개월 이전만 조회 가능, 1000 calls/min)
 *              GET  https://open.coros.com/v2/coros/sport/detail/fit?mode=&subMode=&labelId=&openId=&token=
 *              응답 { result: "0000", message, data: [...] } — 오류도 HTTP 200 + 0 이 아닌 result (5006/5010 토큰·openId 오류)
 *   · Webhook: POST <파트너 수신 URL> — 요청 헤더 `client` · `secret` 로 파트너 검증(문서 §5.3.2)
 *              본문 { sportDataList: [ { openId, labelId, mode, subMode, distance(m), duration(s),
 *                    startTime/endTime(epoch s), startTimezone/endTimezone(15분 단위), avgSpeed, fitUrl, ... } ] }
 *              응답 { "message": "ok", "result": "0000" } — 0000 이 아니면 COROS 가 재전송(중복 가능 → 멱등 처리)
 *              5분마다 푸시, 실패 시 2회 재시도, 24시간 이상 실패한 데이터는 더 이상 푸시되지 않는다.
 *              GET <같은 URL> 은 Service Status Check API 로 HTTP 200 이면 정상.
 *
 * ※ 마일리지 룰 엔진은 앱(lib/rules.ts) · 순토(lib/suunto.ts) · 가민 브릿지(OneStep-Coach)와 동일한 규칙이다.
 *   파트너 승인 전에는 COROS_CLIENT_ID / COROS_CLIENT_SECRET 이 없어
 *   UI 는 "코로스 자동 연동 준비 중 · 파트너 승인 후 활성화" 배지만 보여 준다.
 *
 * ※ 공식 문서에서 확인한 것과 확인할 수 없는 것
 *   - 확인됨: authorize/accesstoken/refresh-token/deauthorize URL, 파라미터, 토큰 응답 예시(openId·expires_in 등),
 *             sport/list·detail/fit, 웹훅 헤더(client/secret)·본문 sportDataList 필드·응답 형식, 종목 코드 표(mode/subMode).
 *   - 확인 불가(파트너 승인 후 실 응답으로 확인 필요):
 *       · 토큰 응답의 성공 필드가 snake_case(access_token) 인지 camelCase(accessToken) 인지 (문서 표와 예시가 혼용 →
 *         이 파일은 두 표기를 모두 읽는다.)
 *       · 웹훅 헤더 이름의 정확한 대소문자 (`Client`/`Secret` 가능성 → Headers.get 으로 대소문자 무시하고 읽는다.)
 *       · 웹훅 `avgSpeed` 단위가 문서상 "second/km"(러닝) — 적재에는 사용하지 않는다(거리·시간만 사용).
 *       · triathlonItemList 의 운동 순서·복수 러닝 leg 는 첫 러닝 leg 를 사용한다.
 */

export const COROS_AUTHORIZE_URL = "https://open.coros.com/oauth2/authorize";
export const COROS_TOKEN_URL = "https://open.coros.com/oauth2/accesstoken";
export const COROS_REFRESH_URL = "https://open.coros.com/oauth2/refresh-token";
export const COROS_DEAUTHORIZE_URL = "https://open.coros.com/oauth2/deauthorize";
export const COROS_API_BASE = "https://open.coros.com";
export const COROS_CALLBACK_PATH = "/api/me/coros/callback";
export const COROS_WEBHOOK_PATH = "/api/coros/webhook";
export const COROS_STATE_COOKIE = "crew_coros_state";
export const COROS_STATE_MAX_AGE = 60 * 10; // OAuth 승인 왕복 10분 (code 자체는 30분 유효)
export const COROS_DEFAULT_TOKEN_TTL = 30 * 86_400; // 공식 문서: accessToken 유효 30일

export type CorosConfig = {
  clientId: string;
  clientSecret: string;
  webhookSecret: string;
  /** COROS_CLIENT_ID + COROS_CLIENT_SECRET 모두 설정 — 파트너 승인 후 키가 들어오면 true */
  configured: boolean;
  /** 웹훅 헤더 client/secret 검증 가능 여부 (clientId + webhookSecret 또는 clientSecret) */
  webhookConfigured: boolean;
};

export function getCorosConfig(): CorosConfig {
  const clientId = process.env.COROS_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.COROS_CLIENT_SECRET?.trim() ?? "";
  // (선택) COROS_WEBHOOK_SECRET — 웹훅 `secret` 헤더 기대값 덮어쓰기. 없으면 COROS_CLIENT_SECRET 을 그대로 사용
  const webhookSecret = process.env.COROS_WEBHOOK_SECRET?.trim() ?? "";
  return {
    clientId,
    clientSecret,
    webhookSecret,
    configured: Boolean(clientId && clientSecret),
    webhookConfigured: Boolean(clientId && (webhookSecret || clientSecret)),
  };
}

/** 코로스 OAuth Redirect URI — 공식 도메인 기준(로컬은 NEXT_PUBLIC_SITE_URL 사용). COROS_REDIRECT_URI 로 덮어쓸 수 있다. */
export function corosRedirectUri(): string {
  const explicit = process.env.COROS_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  return `${resolveSiteUrl().replace(/\/+$/, "")}${COROS_CALLBACK_PATH}`;
}

export function buildCorosAuthorizeUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(COROS_AUTHORIZE_URL);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("state", input.state);
  url.searchParams.set("response_type", "code");
  return url.toString();
}

export type CorosTokenResult =
  | {
      ok: true;
      accessToken: string;
      refreshToken: string | null;
      expiresIn: number;
      openId: string;
      raw: Record<string, unknown>;
    }
  | { ok: false; error: string; status?: number };

function stringField(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return "";
}

/** COROS 응답은 HTTP 200 이어도 `result` 가 "0000" 이 아니면 실패다 (5006 인증 오류 · 5010 openId 오류 등) */
function corosResultFailed(json: Record<string, unknown> | null): string | null {
  if (!json) return null;
  const result = typeof json.result === "string" || typeof json.result === "number" ? String(json.result).trim() : "";
  if (!result) return null;
  if (/^0+$/.test(result)) return null;
  const message = typeof json.message === "string" ? json.message.trim() : "";
  return message ? `${result}:${message}` : result;
}

/** authorization code → accessToken / refreshToken / openId 교환 */
export async function exchangeCorosCode(code: string, redirectUri: string): Promise<CorosTokenResult> {
  const cfg = getCorosConfig();
  if (!cfg.clientId || !cfg.clientSecret) return { ok: false, error: "not_configured" };
  try {
    const body = new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      code,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });
    const res = await fetch(COROS_TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: body.toString(),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    const failed = corosResultFailed(json);
    if (!res.ok || !json || failed) {
      console.error("[coros] token exchange failed", res.status, failed ?? "no_body");
      return { ok: false, error: `token_exchange_failed_${res.status}`, status: res.status };
    }
    // 문서 예시는 access_token / refresh_token / expires_in / openId (표에는 camelCase 도 혼용) → 둘 다 읽는다
    const inner =
      json.data && typeof json.data === "object" ? (json.data as Record<string, unknown>) : json;
    const accessToken = stringField(inner, ["access_token", "accessToken"]);
    const openId = stringField(inner, ["openId", "openid", "open_id"]);
    if (!accessToken || !openId) {
      console.error("[coros] token exchange missing fields", res.status, Object.keys(inner).join(","));
      return { ok: false, error: "token_exchange_invalid_response", status: res.status };
    }
    const refreshToken = stringField(inner, ["refresh_token", "refreshToken"]) || null;
    const expiresInRaw = Number(inner.expires_in ?? inner.expiresIn);
    const expiresIn =
      Number.isFinite(expiresInRaw) && expiresInRaw > 0 ? Math.round(expiresInRaw) : COROS_DEFAULT_TOKEN_TTL;
    return {
      ok: true,
      accessToken,
      refreshToken,
      expiresIn,
      openId,
      raw: json,
    };
  } catch (error) {
    console.error("[coros] token exchange error", error instanceof Error ? error.message : error);
    return { ok: false, error: "token_exchange_error" };
  }
}

/**
 * refresh_token → 현재 accessToken 유효기간 30일 연장.
 *  · 공식 문서 §3.3: refresh 성공 시 현재 accessToken 의 유효기간이 지금부터 한 달 뒤로 갱신되며
 *    응답은 { result: "0000", message: "OK" } 뿐 (새 access_token을 주지 않는다). refreshToken 은 만료 없음.
 */
export async function refreshCorosToken(
  refreshToken: string,
  currentAccessToken: string,
): Promise<CorosTokenResult> {
  const cfg = getCorosConfig();
  if (!cfg.clientId || !cfg.clientSecret) return { ok: false, error: "not_configured" };
  if (!refreshToken) return { ok: false, error: "missing_refresh_token" };
  if (!currentAccessToken) return { ok: false, error: "missing_access_token" };
  try {
    const body = new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    });
    const res = await fetch(COROS_REFRESH_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: body.toString(),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    const failed = corosResultFailed(json);
    if (!res.ok || !json || failed) {
      return { ok: false, error: `token_refresh_failed_${res.status}`, status: res.status };
    }
    const inner =
      json.data && typeof json.data === "object" ? (json.data as Record<string, unknown>) : json;
    const accessToken = stringField(inner, ["access_token", "accessToken"]) || currentAccessToken;
    const refreshTokenNext = stringField(inner, ["refresh_token", "refreshToken"]) || refreshToken;
    const expiresInRaw = Number(inner.expires_in ?? inner.expiresIn);
    const expiresIn =
      Number.isFinite(expiresInRaw) && expiresInRaw > 0 ? Math.round(expiresInRaw) : COROS_DEFAULT_TOKEN_TTL;
    return {
      ok: true,
      accessToken,
      refreshToken: refreshTokenNext,
      expiresIn,
      openId: stringField(inner, ["openId", "openid", "open_id"]),
      raw: json,
    };
  } catch (error) {
    console.error("[coros] token refresh error", error instanceof Error ? error.message : error);
    return { ok: false, error: "token_refresh_error" };
  }
}

/** 연동 해제 시 COROS 토큰 무효화 — 실패해도 로컬 연결 행 삭제는 계속 진행한다 (best-effort) */
export async function deauthorizeCorosToken(accessToken: string): Promise<boolean> {
  if (!accessToken) return false;
  try {
    const url = `${COROS_DEAUTHORIZE_URL}?token=${encodeURIComponent(accessToken)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { token: accessToken, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return res.ok && !corosResultFailed(json);
  } catch (error) {
    console.warn("[coros] deauthorize failed", error instanceof Error ? error.message : error);
    return false;
  }
}

/**
 * 코로스 운동 기록 조회 (GET /v2/coros/sport/list) — 파트너 승인 후 과거 기록 백필용으로 규격대로 준비.
 *  · startDate / endDate: YYYYMMDD, 1회 최대 30일, 오늘로부터 3개월 이전 데이터는 조회 불가.
 *  · 1000 calls/min 제한 (초과 시 429).
 */
export async function fetchCorosWorkoutRecords(
  accessToken: string,
  openId: string,
  startDate: string,
  endDate: string,
): Promise<{ ok: true; workouts: CorosWorkoutItem[] } | { ok: false; error: string; status?: number }> {
  if (!accessToken || !openId) return { ok: false, error: "missing_credentials" };
  try {
    const url = new URL(`${COROS_API_BASE}/v2/coros/sport/list`);
    url.searchParams.set("token", accessToken);
    url.searchParams.set("openId", openId);
    url.searchParams.set("startDate", startDate);
    url.searchParams.set("endDate", endDate);
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    const failed = corosResultFailed(json);
    if (!res.ok || !json || failed) return { ok: false, error: `sport_list_failed_${res.status}`, status: res.status };
    const data = Array.isArray(json.data) ? (json.data as unknown[]) : [];
    const workouts: CorosWorkoutItem[] = data
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
      .map((item) => item as CorosWorkoutItem);
    return { ok: true, workouts };
  } catch (error) {
    console.error("[coros] sport list fetch error", error instanceof Error ? error.message : error);
    return { ok: false, error: "sport_list_error" };
  }
}

// ─────────────────────────────────────────────────────────────
// 웹훅 헤더 검증 — 문서 §5.3.2: 요청 헤더 `client` · `secret` (파트너에게 COROS 가 발급한 값)
// ─────────────────────────────────────────────────────────────

function safeTextEqual(actual: string, expected: string): boolean {
  if (!actual || !expected) return false;
  const a = Buffer.from(actual, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * 웹훅 요청 헤더 검증.
 *  · `client` 헤더 === COROS_CLIENT_ID
 *  · `secret` 헤더 === COROS_WEBHOOK_SECRET (설정 시) 또는 COROS_CLIENT_SECRET (기본)
 *  · 문서 예시에는 서명(HMAC)이 없고 헤더 값 비교만 명시되어 있다. 대소문자는 Headers.get 이 무시한다.
 */
export function verifyCorosWebhookHeaders(headers: Headers, cfg: CorosConfig = getCorosConfig()): boolean {
  if (!cfg.configured) return false;
  const client = (headers.get("client") ?? "").trim();
  const secret = (headers.get("secret") ?? "").trim();
  const expectedSecret = cfg.webhookSecret || cfg.clientSecret;
  return safeTextEqual(client, cfg.clientId) && safeTextEqual(secret, expectedSecret);
}

// ─────────────────────────────────────────────────────────────
// 워크아웃 분류 — 공식 문서 "Workout type details" (mode = Parent, subMode = Child)
// ─────────────────────────────────────────────────────────────

/**
 * COROS mode:subMode → 크루원 러닝 4분류.
 *   8:1 Outdoor Run · 8:2 Indoor Run(트레드밀) · 15:1 Trail Run · 20:1 Track Run
 *   (13:1 Triathlon · 13:2 Multisport 는 triathlonItemList 안의 러닝 leg 로 분류)
 */
const COROS_RUNNING_ACTIVITY: Record<string, ActivityCategory> = {
  "8:1": "OUTDOOR_RUN",
  "8:2": "TREADMILL_RUN",
  "15:1": "TRAIL_RUN",
  "20:1": "TRACK_RUN",
};

const COROS_SPORT_LABEL: Record<string, string> = {
  "8:1": "Outdoor Run",
  "8:2": "Indoor Run",
  "15:1": "Trail Run",
  "20:1": "Track Run",
  "13:1": "Triathlon",
  "13:2": "Multisport",
};

export function classifyCorosActivity(mode: unknown, subMode: unknown): ActivityCategory | null {
  const m = Number(mode);
  const s = Number(subMode);
  if (!Number.isFinite(m) || m <= 0) return null;
  if (Number.isFinite(s)) {
    const exact = COROS_RUNNING_ACTIVITY[`${m}:${s}`];
    if (exact) return exact;
  }
  // subMode 누락·미기재 시 상위 mode 로만 보조 판별
  if (m === 8) return "OUTDOOR_RUN";
  if (m === 15) return "TRAIL_RUN";
  if (m === 20) return "TRACK_RUN";
  return null;
}

function corosSportLabel(mode: unknown, subMode: unknown): string {
  const key = `${Number(mode)}:${Number(subMode)}`;
  return COROS_SPORT_LABEL[key] ?? "Run";
}

// ─────────────────────────────────────────────────────────────
// 웹훅 sportDataList → crew_mileage_logs 적재
// ─────────────────────────────────────────────────────────────

export type CorosWorkoutItem = {
  openId?: unknown;
  labelId?: unknown;
  planWorkoutId?: unknown;
  mode?: unknown;
  subMode?: unknown;
  deviceName?: unknown;
  distance?: unknown;
  calorie?: unknown;
  avgSpeed?: unknown;
  avgFrequency?: unknown;
  step?: unknown;
  startTime?: unknown;
  endTime?: unknown;
  startTimezone?: unknown;
  endTimezone?: unknown;
  duration?: unknown;
  fitUrl?: unknown;
  triathlonItemList?: unknown;
  [k: string]: unknown;
};

export type CorosWebhookPayload = {
  sportDataList?: unknown;
  [k: string]: unknown;
};

export type CorosConnectionRow = {
  id: string;
  member_id: string;
  coros_open_id: string;
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
  scope: string | null;
  connected_at: string;
  last_synced_at: string | null;
};

export type CorosApplyResult = {
  openId: string;
  labelId: string | null;
  /** openId 가 크루원과 연결돼 있는지 */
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

/** COROS 타임스탬프 — 문서상 초 단위지만 밀리초가 들어와도 처리 */
function corosEpochMs(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n > 1e12 ? n : n * 1000;
}

async function findCorosConnectionByOpenId(openId: string): Promise<CorosConnectionRow | null> {
  const db = getDb();
  const { data, error } = await db
    .from("crew_coros_connections")
    .select("*")
    .eq("coros_open_id", openId)
    .maybeSingle();
  if (error) {
    console.error("[coros] connection lookup failed", error.code ?? "", error.message ?? "");
    return null;
  }
  return (data as CorosConnectionRow | null) ?? null;
}

/** 지금(now) 진행 중인 시즌 중 활동 시각·날짜가 시즌 기간 안에 들어오는 시즌 한 곳 */
function pickActiveSeasonForCoros(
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

async function getCorosSeasonEntry(seasonId: string, crewId: string): Promise<CrewSeasonEntryRow | null> {
  const db = getDb();
  const { data } = await db
    .from("crew_season_entries")
    .select("*")
    .eq("season_id", seasonId)
    .eq("crew_id", crewId)
    .maybeSingle();
  return (data as CrewSeasonEntryRow | null) ?? null;
}

type CorosRunLeg = {
  category: ActivityCategory;
  label: string;
  distanceMeters: number;
  durationSec: number | null;
  rawMode: unknown;
  rawSubMode: unknown;
};

/** 웹훅 항목에서 러닝 leg 를 뽑는다 — 트라이애슬론/멀티스포츠는 triathlonItemList 안의 러닝 leg 사용 */
function extractCorosRun(item: CorosWorkoutItem): CorosRunLeg | null {
  const mode = Number(item.mode);
  const subMode = Number(item.subMode);
  const isMultisport = mode === 13 && Array.isArray(item.triathlonItemList);

  if (isMultisport) {
    const legs = (item.triathlonItemList as unknown[]).filter(
      (leg): leg is Record<string, unknown> => Boolean(leg) && typeof leg === "object",
    );
    const runLeg = legs.find((leg) => classifyCorosActivity(leg.mode, leg.subMode) !== null);
    if (!runLeg) return null;
    const category = classifyCorosActivity(runLeg.mode, runLeg.subMode);
    if (!category) return null;
    const dist = Number(runLeg.distance);
    const dur = Number(runLeg.duration);
    return {
      category,
      label: corosSportLabel(runLeg.mode, runLeg.subMode),
      distanceMeters: Number.isFinite(dist) ? dist : NaN,
      durationSec: Number.isFinite(dur) && dur > 0 ? Math.round(dur) : null,
      rawMode: runLeg.mode,
      rawSubMode: runLeg.subMode,
    };
  }

  const category = classifyCorosActivity(mode, subMode);
  if (!category) return null;
  const dist = Number(item.distance);
  const startMs = corosEpochMs(item.startTime);
  const endMs = corosEpochMs(item.endTime);
  const durationRaw = Number(item.duration);
  const durationSec =
    Number.isFinite(durationRaw) && durationRaw > 0
      ? Math.round(durationRaw)
      : startMs && endMs && endMs > startMs
        ? Math.round((endMs - startMs) / 1000)
        : null;
  return {
    category,
    label: corosSportLabel(mode, subMode),
    distanceMeters: Number.isFinite(dist) ? dist : NaN,
    durationSec,
    rawMode: item.mode,
    rawSubMode: item.subMode,
  };
}

/**
 * 코로스 워크아웃 1건(sportDataList 항목)을 크루원 기록으로 적재.
 *  · openId → crew_coros_connections → 회원
 *  · 대항전·챌린지 실적은 대항전 대표 크루(is_competition_crew) 1곳에만 적재(이중 집계 방지)
 *  · 러닝 계열(mode/subMode)만 적재, 룰 미달·일일 상한 초과는 mileage_counted=false 로 훈련 분석용만 남긴다
 *  · 중복 방지: source='coros' + external_id=labelId (UNIQUE)
 */
export async function applyCorosWorkoutToCrew(
  input: CorosWorkoutItem,
  now: Date = new Date(),
): Promise<CorosApplyResult> {
  const openId = typeof input.openId === "string" ? input.openId.trim() : String(input.openId ?? "").trim();
  const labelId = typeof input.labelId === "string" ? input.labelId.trim() : String(input.labelId ?? "").trim();
  if (!openId) return { openId: "", labelId: labelId || null, known: false, applied: false, skipped: "missing_openid" };
  if (!labelId) return { openId, labelId: null, known: true, applied: false, skipped: "missing_label_id" };

  const connection = await findCorosConnectionByOpenId(openId);
  if (!connection) return { openId, labelId, known: false, applied: false, skipped: "unknown_user" };

  const db = getDb();
  const run = extractCorosRun(input);
  if (!run) return { openId, labelId, known: true, applied: false, skipped: "not_running" };

  const distanceMeters = run.distanceMeters;
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) {
    return { openId, labelId, known: true, applied: false, skipped: "distance_missing" };
  }
  const distanceKm = round2(distanceMeters / 1000);
  if (distanceKm <= 0) return { openId, labelId, known: true, applied: false, skipped: "distance_too_small" };

  const startMs = corosEpochMs(input.startTime);
  const today = todayKstDateKey(now);
  let activityDate = startMs ? isoToKstDateKey(new Date(startMs).toISOString()) : null;
  if (!activityDate) activityDate = today;
  if (activityDate > today) activityDate = today;
  const activityAt = startMs ? new Date(startMs) : null;

  // 2차 배치 — 서로 독립인 조회를 한 번에: 회원 · 소속(다중 크루) · 시즌 전체 · 중복 확인
  const [memberRes, memberships, seasonsRes, dupRes] = await Promise.all([
    db.from("crew_members").select("id, crew_id, team_id, name, join_status").eq("id", connection.member_id).maybeSingle(),
    listMembershipsForMember(connection.member_id),
    db.from("crew_seasons").select("*").order("start_date", { ascending: false }),
    db.from("crew_mileage_logs").select("id").eq("source", "coros").eq("external_id", labelId).maybeSingle(),
  ]);

  const memberData = memberRes.data as { id: string; crew_id: string | null; team_id: string | null; name: string; join_status: string | null } | null;
  if (!memberData) return { openId, labelId, known: false, applied: false, skipped: "member_not_found" };
  const member = memberData;
  if (dupRes.data) return { openId, labelId, known: true, applied: false, skipped: "duplicate" };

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
  if (!competitionCrewId) return { openId, labelId, known: true, applied: false, skipped: "no_crew" };

  // 대항전 시즌 매칭 — 지금 진행 중(active)이고 활동 시각·날짜가 시즌 기간 안일 때만 season_id 를 붙인다.
  const seasons = (seasonsRes.data as CrewSeasonRow[] | null) ?? [];
  const season = pickActiveSeasonForCoros(seasons, activityDate, activityAt, now);
  const latestSeason = seasons[0] ?? null;
  const ruleSeason = season ?? latestSeason;

  // 3차 배치 — 시즌 참전 정보(크루 오버라이드) + 같은 날 이미 인정된 거리(일일 상한)
  const [entry, todayLogsRes] = await Promise.all([
    ruleSeason ? getCorosSeasonEntry(ruleSeason.id, competitionCrewId) : Promise.resolve(null),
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
    category: run.category,
    distanceKm,
    dateKey: activityDate,
    rules,
    creditedSoFarKm,
  });

  const ruleNote = evaluation.accepted
    ? [evaluation.note, inSeason ? null : "월간 마일리지 반영"].filter(Boolean).join(" · ") || null
    : `${evaluation.reason ?? "룰 미달"} · 훈련 분석용`;

  const deviceName = typeof input.deviceName === "string" ? input.deviceName.trim() : "";
  const memo = `COROS ${run.label}${deviceName ? ` · ${deviceName}` : ""}`.slice(0, 120);

  const row = {
    crew_id: competitionCrewId,
    member_id: member.id,
    season_id: inSeason ? (season?.id ?? null) : null,
    team_id: competitionTeamId,
    activity_date: activityDate,
    distance_km: distanceKm,
    credited_km: evaluation.accepted ? evaluation.creditedKm : 0,
    duration_seconds: run.durationSec,
    activity_type: run.category,
    raw_activity_type: run.rawMode !== undefined && run.rawMode !== null ? `coros:${String(run.rawMode)}/${String(run.rawSubMode ?? "")}` : null,
    memo,
    source: "coros",
    external_id: labelId,
    verification_status: "coros_verified",
    rule_note: ruleNote,
    raw_payload: input as unknown as Record<string, unknown>,
    mileage_counted: evaluation.accepted,
  };

  // 마지막 동기화 시각 갱신은 insert 와 병렬로 (실패해도 적재 결과에는 영향 없음)
  const nowIso = now.toISOString();
  const [{ error: insertError }] = await Promise.all([
    db.from("crew_mileage_logs").insert(row),
    db
      .from("crew_coros_connections")
      .update({ last_synced_at: nowIso, updated_at: nowIso })
      .eq("id", connection.id),
  ]);
  if (insertError) {
    if (insertError.code === "23505") {
      return { openId, labelId, known: true, applied: false, skipped: "duplicate" };
    }
    throw new Error(insertError.message);
  }

  if (!evaluation.accepted) {
    console.info("[coros] rule skip", {
      labelId,
      memberId: member.id,
      reason: evaluation.reason,
    });
    return { openId, labelId, known: true, applied: false, creditedKm: 0, skipped: evaluation.reason ?? "rule_rejected" };
  }
  return { openId, labelId, known: true, applied: true, creditedKm: evaluation.creditedKm };
}

/** 웹훅 sportDataList 배치 전체 처리 — 항목별 결과를 돌려준다 */
export async function applyCorosSportDataList(
  payload: CorosWebhookPayload,
  now: Date = new Date(),
): Promise<{ results: CorosApplyResult[]; received: number }> {
  const list = Array.isArray(payload.sportDataList) ? payload.sportDataList : [];
  const results: CorosApplyResult[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") {
      results.push({ openId: "", labelId: null, known: false, applied: false, skipped: "invalid_item" });
      continue;
    }
    results.push(await applyCorosWorkoutToCrew(raw as CorosWorkoutItem, now));
  }
  return { results, received: list.length };
}

export type { ActivityCategory };
export { isActivityCategory };
