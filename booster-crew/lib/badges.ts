/**
 * 크루허브(CrewHub) 전용 뱃지 시스템 — 클라이언트·서버 공용 순수 로직
 *
 *  · 별도 수동 DB 조작 없이 서버 실데이터(공식 인증 기록 · 마일리지 로그 · 가민 연동)로 즉시 판정한다.
 *  · 마라톤 공식 인증 풀코스 5종은 crew_official_records(status='active', distance='full')만 인정한다.
 *  · 활동·마일리지·스트릭 뱃지는 crew_mileage_logs(가민 + 직접 입력)와 가민 연동 상태로 판정한다.
 *  · "월간 마일리지"는 현재 DB 집계 규칙 그대로 — mileage_counted=true(가민 연동 이후 · 크루 룰 반영) credited_km 합계.
 */

export type BadgeCategory = "marathon" | "mileage" | "activity";

export type BadgeTheme =
  | "gold"
  | "fire"
  | "amber"
  | "blue"
  | "emerald"
  | "ice"
  | "obsidian"
  | "sky"
  | "violet"
  | "orange";

export type BadgeDef = {
  id: string;
  name: string;
  emoji: string;
  category: BadgeCategory;
  theme: BadgeTheme;
  /** 대표 뱃지(최대 3개) 정렬용 — 높을수록 대표성 높음 */
  priority: number;
  /** 획득 조건 한 줄 */
  requirement: string;
  /** 짧은 설명 */
  hint: string;
};

/** 뱃지 정의 — 표시 순서: 마라톤 5종 → 월간 마일리지 3종 → 활동 4종 */
export const MEMBER_BADGES: readonly BadgeDef[] = [
  {
    id: "sub3",
    name: "Sub-3",
    emoji: "👑",
    category: "marathon",
    theme: "gold",
    priority: 100,
    requirement: "공식 인증 풀코스 3:00:00 미만",
    hint: "풀코스를 3시간 안에 완주한 국내 최상위 주자",
  },
  {
    id: "single",
    name: "싱글",
    emoji: "🔥",
    category: "marathon",
    theme: "fire",
    priority: 90,
    requirement: "공식 인증 풀코스 3:10:00 미만",
    hint: "한국 마라톤 전통의 '싱글(3시간 10분 이내)' 주자",
  },
  {
    id: "b330",
    name: "330",
    emoji: "⚡",
    category: "marathon",
    theme: "amber",
    priority: 80,
    requirement: "공식 인증 풀코스 3:30:00 미만",
    hint: "풀코스 3시간 30분 이내 — 서브3·싱글 러너의 관문",
  },
  {
    id: "sub4",
    name: "Sub-4",
    emoji: "🏃",
    category: "marathon",
    theme: "blue",
    priority: 70,
    requirement: "공식 인증 풀코스 4:00:00 미만",
    hint: "풀코스 4시간 이내 완주",
  },
  {
    id: "finisher",
    name: "풀 완주자",
    emoji: "🏅",
    category: "marathon",
    theme: "emerald",
    priority: 60,
    requirement: "공식 인증 풀코스 완주 기록 1건 이상",
    hint: "42.195km 공식 대회 풀코스 완주자",
  },
  {
    id: "club300",
    name: "300km 클럽",
    emoji: "💎",
    category: "mileage",
    theme: "obsidian",
    priority: 55,
    requirement: "한 달 마일리지 300km 달성",
    hint: "한 달 동안 300km 이상 달린 월간 마일리지 클럽",
  },
  {
    id: "club200",
    name: "200km 클럽",
    emoji: "🥇",
    category: "mileage",
    theme: "gold",
    priority: 50,
    requirement: "한 달 마일리지 200km 달성",
    hint: "한 달 동안 200km 이상 달린 월간 마일리지 클럽",
  },
  {
    id: "club100",
    name: "100km 클럽",
    emoji: "🧊",
    category: "mileage",
    theme: "ice",
    priority: 45,
    requirement: "한 달 마일리지 100km 달성",
    hint: "한 달 동안 100km 이상 달린 월간 마일리지 클럽",
  },
  {
    id: "streak7",
    name: "7일 연속 런",
    emoji: "📆",
    category: "activity",
    theme: "orange",
    priority: 40,
    requirement: "7일 이상 연속으로 러닝 기록",
    hint: "하루도 빠지지 않고 7일 넘게 달린 끈기",
  },
  {
    id: "official_any",
    name: "공식 기록 인증",
    emoji: "📜",
    category: "activity",
    theme: "violet",
    priority: 35,
    requirement: "종목 무관 공식 인증 기록 1건 이상",
    hint: "마라톤 대회 공식 기록을 크루허브에 인증한 러너",
  },
  {
    id: "garmin",
    name: "가민 연동러",
    emoji: "⌚",
    category: "activity",
    theme: "emerald",
    priority: 30,
    requirement: "가민 자동 연동 완료",
    hint: "가민 커넥트 시계 기록이 자동으로 올라오는 러너",
  },
  {
    id: "first_run",
    name: "첫 러닝 인증",
    emoji: "👟",
    category: "activity",
    theme: "sky",
    priority: 20,
    requirement: "누적 러닝 기록 1건 이상",
    hint: "크루허브에 첫 러닝 기록을 남겼어요",
  },
];

export const MEMBER_BADGE_MAP: Record<string, BadgeDef> = Object.fromEntries(
  MEMBER_BADGES.map((b) => [b.id, b]),
);

export type BadgeLogLike = {
  activity_date?: string | null;
  credited_km?: number | string | null;
  mileage_counted?: boolean | null;
};

export type OfficialRecordLite = {
  distance?: string | null;
  record_seconds?: number | string | null;
  status?: string | null;
};

export type MemberBadgeSummary = {
  /** 이번 달(KST) 마일리지 — mileage_counted=true credited_km 합계(현재 DB 집계 규칙) */
  monthKm: number;
  /** 역대 가장 많이 달린 달의 마일리지 — 월간 클럽 뱃지 영구 판정용 */
  bestMonthKm: number;
  /** 누적 러닝 기록 수(가민 + 직접 입력) */
  totalRuns: number;
  /** 최장 연속 러닝 일수 */
  longestStreak: number;
  /** 오늘(또는 어제)까지 이어지는 현재 연속 일수 */
  currentStreak: number;
  /** 러닝 기록이 있는 날짜 수 */
  activityDays: number;
};

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function isDateKey(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function dayNumber(dateKey: string): number {
  const [y, m, d] = dateKey.slice(0, 10).split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** 기록 목록에서 마일리지·연속 러닝 요약을 계산한다 (클라이언트·서버 동일) */
export function summarizeBadgeLogs(logs: BadgeLogLike[], today: string): MemberBadgeSummary {
  const monthKey = today.slice(0, 7);
  const monthTotals = new Map<string, number>();
  const daySet = new Set<string>();
  let totalRuns = 0;

  for (const log of logs) {
    const date = typeof log?.activity_date === "string" ? log.activity_date.slice(0, 10) : "";
    if (!isDateKey(date)) continue;
    totalRuns += 1;
    daySet.add(date);
    // 현재 DB 집계 규칙: 연동 전 기록(mileage_counted=false)은 마일리지에서 제외
    if (log.mileage_counted === false) continue;
    const km = Number(log.credited_km ?? 0);
    if (!Number.isFinite(km) || km <= 0) continue;
    const mk = date.slice(0, 7);
    monthTotals.set(mk, (monthTotals.get(mk) ?? 0) + km);
  }

  const monthKm = round2(monthTotals.get(monthKey) ?? 0);
  let bestMonthKm = monthKm;
  for (const total of monthTotals.values()) {
    if (total > bestMonthKm) bestMonthKm = total;
  }
  bestMonthKm = round2(bestMonthKm);

  // 연속 일수 — 날짜 키 오름차순으로 하루씩 이어지는 구간 계산
  const days = Array.from(daySet).sort();
  let longestStreak = 0;
  let runLen = 0;
  let prev = Number.NaN;
  for (const d of days) {
    const n = dayNumber(d);
    runLen = n === prev + 1 ? runLen + 1 : 1;
    if (runLen > longestStreak) longestStreak = runLen;
    prev = n;
  }

  let currentStreak = 0;
  if (days.length > 0) {
    const last = dayNumber(days[days.length - 1]);
    const todayNum = dayNumber(today);
    if (last === todayNum || last === todayNum - 1) {
      currentStreak = 1;
      for (let i = days.length - 2; i >= 0; i -= 1) {
        if (dayNumber(days[i]) === dayNumber(days[i + 1]) - 1) currentStreak += 1;
        else break;
      }
    }
  }

  return {
    monthKm,
    bestMonthKm,
    totalRuns,
    longestStreak,
    currentStreak,
    activityDays: daySet.size,
  };
}

export type MemberBadgeResult = BadgeDef & {
  earned: boolean;
  /** 0~100 */
  progressPct: number;
  /** 진행 상황 한 줄 (예: "이번 달 0.0 / 100km") */
  progressLabel: string;
  /** 획득 시 달성 요약 (예: "최고 2:58:31") */
  achievedLabel: string | null;
};

/** 기록 시간(초) → "2:58:31" / "38:12" */
export function formatBadgeTime(seconds: number | null | undefined): string {
  const total = Math.round(Number(seconds ?? 0));
  if (!Number.isFinite(total) || total <= 0) return "-";
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function timeBadge(
  def: BadgeDef,
  thresholdSec: number,
  bestFullSec: number | null,
): MemberBadgeResult {
  if (bestFullSec === null) {
    return {
      ...def,
      earned: false,
      progressPct: 0,
      progressLabel: "공식 인증 풀코스 기록 없음",
      achievedLabel: null,
    };
  }
  const earned = bestFullSec < thresholdSec;
  const pct = earned ? 100 : Math.max(0, Math.min(99, Math.round((thresholdSec / bestFullSec) * 100)));
  const gap = bestFullSec - thresholdSec;
  return {
    ...def,
    earned,
    progressPct: pct,
    progressLabel: earned
      ? `공식 풀코스 최고 ${formatBadgeTime(bestFullSec)}`
      : `공식 풀코스 최고 ${formatBadgeTime(bestFullSec)} · ${formatBadgeTime(gap)} 단축하면 획득`,
    achievedLabel: earned ? `최고 ${formatBadgeTime(bestFullSec)}` : null,
  };
}

function monthClubBadge(
  def: BadgeDef,
  thresholdKm: number,
  summary: MemberBadgeSummary,
): MemberBadgeResult {
  const earned = summary.bestMonthKm >= thresholdKm;
  const pct = earned ? 100 : Math.max(0, Math.min(99, Math.round((summary.bestMonthKm / thresholdKm) * 100)));
  return {
    ...def,
    earned,
    progressPct: pct,
    progressLabel:
      summary.bestMonthKm === summary.monthKm
        ? `이번 달 ${round1(summary.monthKm)} / ${thresholdKm}km`
        : `이번 달 ${round1(summary.monthKm)}km · 최고 ${round1(summary.bestMonthKm)} / ${thresholdKm}km`,
    achievedLabel: earned ? `월간 최고 ${round1(summary.bestMonthKm)}km` : null,
  };
}

/**
 * 뱃지 판정 — 공식 인증 기록(활성) · 가민 연동 여부 · 로그 요약으로 즉시 계산
 */
export function evaluateBadges(input: {
  today: string;
  summary: MemberBadgeSummary;
  garminConnected: boolean;
  officialRecords: OfficialRecordLite[];
}): MemberBadgeResult[] {
  const { summary, garminConnected, today } = input;
  const official = (input.officialRecords ?? []).filter(
    (r) => !r.status || r.status === "active",
  );
  const fullRecords = official
    .filter((r) => r.distance === "full")
    .map((r) => Number(r.record_seconds ?? 0))
    .filter((s) => Number.isFinite(s) && s > 0);
  const bestFullSec = fullRecords.length > 0 ? Math.min(...fullRecords) : null;

  const results: MemberBadgeResult[] = [];
  for (const def of MEMBER_BADGES) {
    switch (def.id) {
      case "sub3":
        results.push(timeBadge(def, 10800, bestFullSec));
        break;
      case "single":
        results.push(timeBadge(def, 11400, bestFullSec));
        break;
      case "b330":
        results.push(timeBadge(def, 12600, bestFullSec));
        break;
      case "sub4":
        results.push(timeBadge(def, 14400, bestFullSec));
        break;
      case "finisher": {
        const earned = fullRecords.length > 0;
        results.push({
          ...def,
          earned,
          progressPct: earned ? 100 : 0,
          progressLabel: earned
            ? `공식 풀코스 완주 ${fullRecords.length}회 · 최고 ${formatBadgeTime(bestFullSec)}`
            : "공식 인증 풀코스 완주 기록 없음",
          achievedLabel: earned ? `공식 풀코스 완주 ${fullRecords.length}회` : null,
        });
        break;
      }
      case "club300":
        results.push(monthClubBadge(def, 300, summary));
        break;
      case "club200":
        results.push(monthClubBadge(def, 200, summary));
        break;
      case "club100":
        results.push(monthClubBadge(def, 100, summary));
        break;
      case "streak7": {
        const earned = summary.longestStreak >= 7;
        results.push({
          ...def,
          earned,
          progressPct: Math.max(0, Math.min(100, Math.round((summary.longestStreak / 7) * 100))),
          progressLabel:
            summary.longestStreak > 0
              ? `최장 ${summary.longestStreak}일 연속 / 7일${summary.currentStreak > 0 ? ` · 현재 ${summary.currentStreak}일` : ""}`
              : "연속 러닝 기록 없음",
          achievedLabel: earned ? `최장 ${summary.longestStreak}일 연속` : null,
        });
        break;
      }
      case "official_any": {
        const earned = official.length > 0;
        results.push({
          ...def,
          earned,
          progressPct: earned ? 100 : 0,
          progressLabel: earned ? `공식 인증 기록 ${official.length}건` : "공식 인증 기록 없음",
          achievedLabel: earned ? `공식 인증 ${official.length}건` : null,
        });
        break;
      }
      case "garmin":
        results.push({
          ...def,
          earned: garminConnected,
          progressPct: garminConnected ? 100 : 0,
          progressLabel: garminConnected ? "가민 자동 연동 완료" : "가민 자동 연동 전",
          achievedLabel: garminConnected ? "가민 자동 연동" : null,
        });
        break;
      case "first_run": {
        const earned = summary.totalRuns >= 1;
        results.push({
          ...def,
          earned,
          progressPct: earned ? 100 : 0,
          progressLabel: earned ? `누적 러닝 ${summary.totalRuns}회` : "첫 러닝 기록 없음",
          achievedLabel: earned ? `첫 기록 · 누적 ${summary.totalRuns}회` : null,
        });
        break;
      }
      default:
        break;
    }
  }
  // today 는 시그니처 정렬용 — 참조해 lint 경고 방지
  void today;
  return results;
}

/** 대표 획득 뱃지 — priority 높은 순으로 최대 N개 */
export function pickTopEarnedBadges(
  badges: MemberBadgeResult[],
  max = 3,
): MemberBadgeResult[] {
  return badges
    .filter((b) => b.earned)
    .sort((a, b) => b.priority - a.priority)
    .slice(0, max);
}

export function countEarnedBadges(badges: MemberBadgeResult[]): number {
  return badges.filter((b) => b.earned).length;
}
