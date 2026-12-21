/**
 * 크루 대회 일정 — 클라이언트·서버 공용 순수 타입/헬퍼
 * (OneStep-Coach center_marathon_schedule + 종목별 참가 신청 구조를 크루허브 크루 단위로 이식)
 */

import { addDaysToDateKey, diffDateKeys, todayKstDateKey } from "@/lib/kst";

export type MarathonDistance = "5km" | "10km" | "half" | "full";

export const MARATHON_DISTANCE_FILTERS: Array<{ id: MarathonDistance; label: string }> = [
  { id: "5km", label: "5KM" },
  { id: "10km", label: "10KM" },
  { id: "half", label: "HALF" },
  { id: "full", label: "FULL" },
];

export const MARATHON_REGIONS = [
  "전체",
  "서울",
  "경기",
  "인천",
  "강원",
  "충북",
  "충남",
  "대전",
  "세종",
  "전북",
  "전남",
  "광주",
  "경북",
  "대구",
  "경남",
  "부산",
  "울산",
  "제주",
  "해외",
] as const;

export function formatMarathonDistanceLabel(id: string): string {
  return MARATHON_DISTANCE_FILTERS.find((item) => item.id === id)?.label ?? id;
}

export function formatMarathonDistancesLabel(distances: string[]): string {
  if (!distances.length) return "";
  return distances.map(formatMarathonDistanceLabel).join(" · ");
}

/** JSON/배열/문자열 → 유효한 종목 ID만 순서 유지(5KM→10KM→HALF→FULL) */
export function normalizeMarathonDistances(value: unknown): MarathonDistance[] {
  const allowed = new Set<string>(MARATHON_DISTANCE_FILTERS.map((item) => item.id));
  let raw: unknown = value;
  if (typeof value === "string") {
    try {
      raw = JSON.parse(value);
    } catch {
      raw = value.split(/[,|/·\s]+/);
    }
  }
  if (!Array.isArray(raw)) return [];
  const found = new Set<MarathonDistance>();
  for (const item of raw) {
    const id = String(item ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "");
    const mapped: MarathonDistance | null =
      id === "half" || id === "하프" || id === "하프마라톤"
        ? "half"
        : id === "full" || id === "풀" || id === "풀마라톤"
          ? "full"
          : id === "5km" || id === "5k"
            ? "5km"
            : id === "10km" || id === "10k"
              ? "10km"
              : null;
    if (mapped && allowed.has(mapped)) found.add(mapped);
  }
  return MARATHON_DISTANCE_FILTERS.map((item) => item.id).filter((id) => found.has(id));
}

/** 대회 선택 가능 종목 — 저장된 distances 가 있으면 그것, 없으면 전체 4종목 */
export function resolveMarathonEventDistanceOptions(distances: string[] | null | undefined): MarathonDistance[] {
  const stored = normalizeMarathonDistances(distances ?? []);
  return stored.length > 0 ? stored : MARATHON_DISTANCE_FILTERS.map((item) => item.id);
}

export type MarathonSignupView = {
  member_id: string;
  member_name: string;
  signed_at: string;
  distances: MarathonDistance[];
};

export type MarathonEventView = {
  id: string;
  title: string;
  event_date: string;
  event_date_label: string;
  weekday_label: string;
  day_label: string;
  days_until: number;
  is_past: boolean;
  location_label: string;
  region: string;
  registration_url: string | null;
  registration_href: string | null;
  registration_end_date: string | null;
  distances: MarathonDistance[];
  available_distances: MarathonDistance[];
  notes: string;
  is_pinned: boolean;
  is_hidden: boolean;
  signup_count: number;
  signups: MarathonSignupView[];
  is_signed_up: boolean;
  my_distances: MarathonDistance[];
};

export type MarathonMemberOption = {
  id: string;
  name: string;
  crew_role: string;
};

export type MarathonBundle = {
  crewId: string;
  crewName: string;
  events: MarathonEventView[];
  canEdit: boolean;
  members: MarathonMemberOption[];
  viewerMemberId: string;
  viewerName: string;
};

export type MarathonEventInput = {
  id?: string | null;
  title: string;
  event_date: string;
  location_label: string;
  region: string;
  registration_url: string;
  registration_end_date: string;
  distances: string[];
  notes: string;
  is_pinned: boolean;
  is_hidden: boolean;
};

export function normalizeMarathonDate(value: string | null | undefined): string | null {
  const raw = value?.trim().slice(0, 10);
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  return raw;
}

export function formatMarathonEventDateLabel(eventDate: string): string {
  const raw = normalizeMarathonDate(eventDate);
  if (!raw) return eventDate;
  const [, mm, dd] = raw.split("-");
  return `${mm}/${dd}`;
}

export function marathonWeekdayLabel(eventDate: string): string {
  const raw = normalizeMarathonDate(eventDate);
  if (!raw) return "";
  const [y, m, d] = raw.split("-").map(Number);
  return ["일", "월", "화", "수", "목", "금", "토"][new Date(Date.UTC(y, m - 1, d)).getUTCDay()] ?? "";
}

/** D-Day / D-3 / D+2 — KST 달력일 차이 */
export function formatMarathonDayLabel(
  eventDate: string,
  todayKey: string = todayKstDateKey(),
): { day_label: string; days_until: number } {
  const raw = normalizeMarathonDate(eventDate);
  if (!raw) return { day_label: "—", days_until: 0 };
  const daysUntil = diffDateKeys(todayKey, raw);
  if (daysUntil === 0) return { day_label: "D-Day", days_until: 0 };
  if (daysUntil > 0) return { day_label: `D-${daysUntil}`, days_until: daysUntil };
  return { day_label: `D+${Math.abs(daysUntil)}`, days_until: daysUntil };
}

export function resolveMarathonRegistrationHref(url: string | null | undefined): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/** 고정 대회를 위로, 그 다음 다가오는 순(지난 대회는 뒤로) */
export function compareMarathonEventsForDisplay(
  a: Pick<MarathonEventView, "is_pinned" | "event_date" | "is_past" | "title">,
  b: Pick<MarathonEventView, "is_pinned" | "event_date" | "is_past" | "title">,
): number {
  if (Boolean(a.is_pinned) !== Boolean(b.is_pinned)) return a.is_pinned ? -1 : 1;
  const ap = Boolean(a.is_past);
  const bp = Boolean(b.is_past);
  if (ap !== bp) return ap ? 1 : -1;
  if (ap && bp) {
    // 지난 대회는 최근 대회가 위로
    const recent = b.event_date.localeCompare(a.event_date);
    if (recent !== 0) return recent;
  } else {
    const byDate = a.event_date.localeCompare(b.event_date);
    if (byDate !== 0) return byDate;
  }
  return a.title.localeCompare(b.title, "ko");
}

export function nextMarathonDateKey(days = 30): string {
  return addDaysToDateKey(todayKstDateKey(), days);
}
