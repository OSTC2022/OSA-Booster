/**
 * 크루원(CrewOne) — 초대 링크(?from=<slug>) 유입·가입 추적 공용 순수 모듈
 *
 *  · 클라이언트(InviteTracker) · 프록시(proxy.ts) · 서버 API(/api/track/invite, 가입 라우트) · /admin 이 함께 쓴다.
 *  · 외부 의존성·Node 전용 API 없음(프록시 런타임·브라우저 번들 모두 안전).
 *
 *  흐름
 *   1) https://crewone.co.kr/?from=instagram (어느 경로든 ?from=) 로 들어오면
 *      proxy.ts 가 첫 유입(First-touch) 슬러그를 쿠키 crewone_from(30일, Path=/, SameSite=Lax)에 저장한다.
 *   2) InviteTracker(클라이언트)가 같은 값을 localStorage 에도 저장하고, 세션당 1회
 *      POST /api/track/invite 로 방문(visit)을 기록한다.
 *   3) 회원가입이 성공하면 서버가 쿠키 crewone_from 의 슬러그로 signup 이벤트(및 crew_members.signup_source)를 남긴다.
 *   4) /admin 이 crew_invite_stats() 로 슬러그별 방문수·가입수·전환율·최근 방문 시각을 집계한다.
 */

/** 첫 유입 슬러그를 보관하는 쿠키 이름 */
export const INVITE_COOKIE = "crewone_from";
/** 첫 유입 슬러그를 보관하는 localStorage 키 */
export const INVITE_STORAGE_KEY = "crewone_from";
/** 같은 브라우저 세션(탭)에서 같은 링크 방문 기록을 한 번만 보내기 위한 sessionStorage 키 접두어 */
export const INVITE_TRACKED_KEY = "crewone_from_tracked";
/** 쿠키 보존 기간 — 30일 */
export const INVITE_COOKIE_MAX_AGE = 2_592_000;
/** 슬러그 최대 길이 */
export const INVITE_SLUG_MAX = 40;

/** 같은 방문자의 짧은 시간 내 중복 방문 기록을 막는 서버 쿠키(30분) */
export const INVITE_HIT_COOKIE = "crewone_from_hit";
export const INVITE_HIT_MAX_AGE = 1_800;

/** 슬러그 허용 형식 — 소문자·숫자·밑줄·하이픈 1~40자 */
export const INVITE_SLUG_PATTERN = /^[a-z0-9_-]{1,40}$/;

export const INVITE_EVENT_TYPE = {
  visit: "visit",
  signup: "signup",
} as const;

export type InviteEventType = (typeof INVITE_EVENT_TYPE)[keyof typeof INVITE_EVENT_TYPE];

export const INVITE_EVENT_TYPE_LABEL: Record<InviteEventType, string> = {
  visit: "방문",
  signup: "가입",
};

/**
 * ?from= 값 정제 — 앞뒤 공백 제거 + 소문자 변환 후 [a-z0-9_-]{1,40} 만 허용.
 *  · 허용 문자 밖의 값이 하나라도 있으면 null(버림) — 이상한 값·오타로 통계가 오염되지 않게 한다.
 */
export function sanitizeInviteSlug(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const slug = value.trim().toLowerCase();
  if (!slug || slug.length > INVITE_SLUG_MAX) return null;
  return INVITE_SLUG_PATTERN.test(slug) ? slug : null;
}

/** Cookie 헤더 문자열에서 이름이 같은 쿠키의 원문 값을 읽는다 */
export function cookieValueFromHeader(
  cookieHeader: string | null | undefined,
  name: string,
): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() !== name) continue;
    let raw = part.slice(index + 1).trim();
    try {
      raw = decodeURIComponent(raw);
    } catch {
      /* 잘못된 인코딩은 원문 그대로 검사 */
    }
    return raw;
  }
  return null;
}

/** Cookie 헤더 문자열에서 crewone_from 슬러그를 읽는다(없거나 잘못되면 null) */
export function inviteSlugFromCookieHeader(cookieHeader: string | null | undefined): string | null {
  return sanitizeInviteSlug(cookieValueFromHeader(cookieHeader, INVITE_COOKIE));
}

/** 방문 경로 정제 — "/" 로 시작하는 경로만, 쿼리·해시 제거, 200자 제한 */
export function normalizeInvitePath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let path = value.trim();
  if (!path.startsWith("/")) return null;
  const cut = path.search(/[?#]/);
  if (cut >= 0) path = path.slice(0, cut);
  // 제어문자 제거
  path = path.replace(/[\u0000-\u001f\u007f]/g, "");
  if (!path || path.length > 200) path = path.slice(0, 200);
  return path.startsWith("/") ? path : null;
}

/**
 * 크롤러·미리보기 봇·스크립트 UA 판별 — 방문 카운트에서 제외한다.
 *  · 카카오톡·네이버·다음 인앱 브라우저(실제 사람)는 막지 않는다.
 *    (kakaotalk-scrap, naverbot, daumoa 같은 "스크랩/봇" 토큰만 막는다)
 */
export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  const ua = (userAgent ?? "").trim();
  if (!ua) return true;
  return /(googlebot|bingbot|yandexbot|duckduckbot|baiduspider|yeti|naverbot|daumoa|applebot|petalbot|mj12bot|bytespider|ahrefsbot|semrushbot|dotbot|[a-z0-9_-]+bot\/|crawler|spider|slurp|facebookexternalhit|embedly|kakaotalk-scrap|bingpreview|curl\/|wget\/|python-requests|postmanruntime|insomnia|telegrambot|whatsapp\/|slackbot|discordbot|skypeuripreview|linkedinbot|twitterbot|pinterestbot|lighthouse)/i.test(
    ua,
  );
}

export type InviteEventRow = {
  slug: string;
  event_type: string;
  created_at: string;
};

export type InviteLinkStat = {
  slug: string;
  visits: number;
  signups: number;
  /** 방문수 대비 가입수(%) — 방문 0이면 null */
  conversionRate: number | null;
  lastVisitAt: string | null;
  firstVisitAt: string | null;
};

/** 전환율(%) — 소수 첫째 자리 반올림. 방문 0이면 null */
export function inviteConversionRate(visits: number, signups: number): number | null {
  if (!Number.isFinite(visits) || visits <= 0) return null;
  return Math.round((signups / visits) * 1000) / 10;
}

/** 전환율 표시 문자열 — "12.5%" / "—" */
export function formatInviteConversionRate(rate: number | null): string {
  return rate === null ? "—" : `${rate.toFixed(1)}%`;
}

/**
 * 이벤트 행 목록을 슬러그별로 집계 — 방문수 내림차순, 가입수 내림차순, 슬러그 오름차순.
 *  (RPC crew_invite_stats() 를 못 쓸 때의 폴백이자 단위 테스트 대상)
 */
export function aggregateInviteEvents(rows: InviteEventRow[]): InviteLinkStat[] {
  const map = new Map<string, { visits: number; signups: number; lastVisitAt: string | null; firstVisitAt: string | null }>();
  for (const row of rows) {
    const slug = sanitizeInviteSlug(row.slug);
    if (!slug) continue;
    const entry = map.get(slug) ?? { visits: 0, signups: 0, lastVisitAt: null, firstVisitAt: null };
    const at = typeof row.created_at === "string" ? row.created_at : null;
    if (row.event_type === INVITE_EVENT_TYPE.signup) entry.signups += 1;
    else if (row.event_type === INVITE_EVENT_TYPE.visit) {
      entry.visits += 1;
      if (at && (!entry.lastVisitAt || at > entry.lastVisitAt)) entry.lastVisitAt = at;
    }
    if (at && (!entry.firstVisitAt || at < entry.firstVisitAt)) entry.firstVisitAt = at;
    map.set(slug, entry);
  }
  return Array.from(map.entries())
    .map(([slug, e]) => ({
      slug,
      visits: e.visits,
      signups: e.signups,
      conversionRate: inviteConversionRate(e.visits, e.signups),
      lastVisitAt: e.lastVisitAt,
      firstVisitAt: e.firstVisitAt,
    }))
    .sort((a, b) => b.visits - a.visits || b.signups - a.signups || a.slug.localeCompare(b.slug));
}

/** 초대 링크 주소(공유 문구·관리 화면용) */
export function inviteLinkUrl(slug: string, base = "https://crewone.co.kr"): string {
  return `${base}/?from=${encodeURIComponent(slug)}`;
}
