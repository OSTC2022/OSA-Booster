/**
 * 크루원 알림 — 클라이언트·서버 공용 순수 정의
 *  · 알림 종류(카테고리) 6종과 종류별 ON/OFF(notification_prefs) 기본값·필터
 *  · 외부 의존성 없음 (Node 단위 테스트에서 그대로 import 가능)
 */

export const NOTIFICATION_CATEGORIES = [
  { id: "notice", label: "크루 공지", description: "크루 공지가 올라오면" },
  { id: "schedule", label: "일정·정모", description: "크루 일정·정모가 등록되면" },
  { id: "training", label: "주간 훈련표", description: "주간 훈련표가 올라오면" },
  { id: "join", label: "가입 신청·승인", description: "가입 신청·승인·거절 소식" },
  { id: "social", label: "팔로우·소식", description: "팔로우한 크루원의 새 글·댓글" },
  { id: "marathon", label: "대회 접수·일정", description: "대회 접수 시작·신청 대회 D-7/D-1" },
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number]["id"];

export const NOTIFICATION_CATEGORY_IDS: NotificationCategory[] = NOTIFICATION_CATEGORIES.map(
  (c) => c.id,
);

export type NotificationPrefs = Record<NotificationCategory, boolean>;

/** 저장된 notification_prefs(JSONB) → 6종 불리언 (키 없음/이상값은 모두 ON) */
export function normalizeNotificationPrefs(raw: unknown): NotificationPrefs {
  let source: unknown = raw;
  if (typeof raw === "string") {
    try {
      source = JSON.parse(raw);
    } catch {
      source = null;
    }
  }
  const obj = source && typeof source === "object" && !Array.isArray(source)
    ? (source as Record<string, unknown>)
    : {};
  const out = {} as NotificationPrefs;
  for (const id of NOTIFICATION_CATEGORY_IDS) {
    out[id] = obj[id] !== false;
  }
  return out;
}

/** 이 회원이 해당 카테고리 알림을 받는가 (명시적 false 만 OFF, 기본 ON) */
export function isCategoryEnabledForPrefs(raw: unknown, category: NotificationCategory): boolean {
  return normalizeNotificationPrefs(raw)[category] !== false;
}

/** 작성자 본인(actorMemberId) 제외 */
export function excludeActorMemberIds(memberIds: string[], actorMemberId?: string | null): string[] {
  const actor = (actorMemberId ?? "").trim();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of memberIds) {
    const value = (id ?? "").trim();
    if (!value || seen.has(value)) continue;
    if (actor && value === actor) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

export type MemberPrefRow = { id: string; notification_prefs?: unknown };

/**
 * 카테고리별 ON/OFF 필터 — OFF 회원은 인앱(종)과 웹 푸시 모두에서 제외된다.
 *  · preference row 가 없는 회원은 기본 ON 으로 본다.
 */
export function filterMemberIdsByCategoryPrefs(
  memberIds: string[],
  prefRows: MemberPrefRow[],
  category: NotificationCategory,
): string[] {
  const byId = new Map<string, unknown>();
  for (const row of prefRows) {
    if (row?.id) byId.set(row.id, row.notification_prefs);
  }
  const out: string[] = [];
  for (const id of memberIds) {
    if (!id) continue;
    const prefs = byId.has(id) ? byId.get(id) : undefined;
    if (isCategoryEnabledForPrefs(prefs, category)) out.push(id);
  }
  return out;
}

/** 만료된 웹 푸시 구독 응답(404/410) — DB 에서 자동 삭제 대상 */
export function isExpiredPushStatus(statusCode: number | null | undefined): boolean {
  return statusCode === 404 || statusCode === 410;
}

/** 알림 종류 id 가 유효한가 */
export function isNotificationCategory(value: unknown): value is NotificationCategory {
  return typeof value === "string" && (NOTIFICATION_CATEGORY_IDS as string[]).includes(value);
}

/** PATCH 입력(부분 업데이트) → 기존 prefs 에 병합 (알 수 없는 키·불리언이 아닌 값은 무시) */
export function mergeNotificationPrefs(current: unknown, patch: unknown): NotificationPrefs {
  const base = normalizeNotificationPrefs(current);
  if (patch && typeof patch === "object" && !Array.isArray(patch)) {
    const obj = patch as Record<string, unknown>;
    for (const id of NOTIFICATION_CATEGORY_IDS) {
      if (typeof obj[id] === "boolean") base[id] = obj[id] as boolean;
    }
  }
  return base;
}
