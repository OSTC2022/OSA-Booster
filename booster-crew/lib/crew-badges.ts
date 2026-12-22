/**
 * 크루원(CrewOne) 크루 뱃지 컬렉션 — 클라이언트·서버 공용 순수 로직
 *
 *  · 개인 뱃지(lib/badges.ts 50종)와 같은 메탈릭 5등급(브론즈·실버·골드·플래티넘·레전드) 디자인 언어를 쓰되,
 *    조건은 개인보다 훨씬 넓은 "단체(크루) 스케일"로 설계한다 — 총 31종 · 6개 카테고리.
 *      - size     규모·성장 (6종)          — 승인 정식 크루원 수
 *      - monthly  단체 월간 마일리지 (5종)  — 이번 달 크루 누적 인정 마일리지
 *      - total    단체 누적 마일리지 (4종)  — 크루 전체 누적 인정 마일리지
 *      - race     대회·엘리트 (7종)         — 같은 대회 동시 참가 인원 · 공식 Sub-3 주자 보유
 *      - activity 정기런·출석·소통 (6종)    — 정기런 개최 · 누적 출석 · 크루 게시판 글
 *      - battle   크루대항전 (3종)          — 첫 참전 · 시즌 TOP 3 · 시즌 최종 1위
 *  · 별도 수동 DB 조작 없이 서버 실데이터로 즉시 판정한다 (lib/crew-badges-server.ts).
 *  · DB에 기록이 없는 항목은 0으로 정직하게 표시하고 잠금 처리한다.
 */

import type { BadgeShape, BadgeSymbol, BadgeTier } from "@/lib/badges";

export type CrewBadgeCategory = "size" | "monthly" | "total" | "race" | "activity" | "battle";

export type CrewBadgeRule =
  | { kind: "member_count"; count: number }
  | { kind: "monthly_km"; km: number }
  | { kind: "total_km"; km: number }
  | { kind: "race_together"; count: number }
  | { kind: "sub3"; count: number }
  | { kind: "regular_runs"; count: number }
  | { kind: "attendance"; count: number }
  | { kind: "posts"; count: number }
  | { kind: "season_participated" }
  | { kind: "season_top3" }
  | { kind: "season_champion" };

export type CrewBadgeDef = {
  id: string;
  name: string;
  /** 공유·호환용 대표 이모지 (UI 엠블럼은 SVG) */
  emoji: string;
  category: CrewBadgeCategory;
  tier: BadgeTier;
  shape: BadgeShape;
  symbol: BadgeSymbol;
  /** 엠블럼 가운데 큰 글자 (예: "100", "1K", "3") */
  mark?: string;
  /** mark 아래 작은 보조 글자 (예: "명", "월간", "SUB-3") */
  markSub?: string;
  /** 대표 크루 뱃지(최대 3개) 정렬용 — 높을수록 대표성(상위 등급) 높음 */
  priority: number;
  /** 획득 조건 한 줄 */
  requirement: string;
  /** 짧은 설명 */
  hint: string;
  rule: CrewBadgeRule;
};

export const CREW_BADGE_CATEGORIES: readonly { key: CrewBadgeCategory; label: string }[] = [
  { key: "size", label: "규모·성장" },
  { key: "monthly", label: "월간 마일리지" },
  { key: "total", label: "누적 마일리지" },
  { key: "race", label: "대회·엘리트" },
  { key: "activity", label: "정기런·소통" },
  { key: "battle", label: "크루대항전" },
];

export const CREW_BADGE_CATEGORY_LABEL: Record<CrewBadgeCategory, string> = {
  size: "규모·성장",
  monthly: "월간 마일리지",
  total: "누적 마일리지",
  race: "대회·엘리트",
  activity: "정기런·소통",
  battle: "크루대항전",
};

function badge(
  def: Omit<CrewBadgeDef, "shape" | "symbol" | "emoji"> & {
    shape?: BadgeShape;
    symbol?: BadgeSymbol;
    emoji?: string;
  },
): CrewBadgeDef {
  return { shape: "medal", symbol: "spark", emoji: "🏅", ...def };
}

/** 크루 뱃지 정의 — 총 31종 (규모 6 + 월간 5 + 누적 4 + 대회·엘리트 7 + 정기런·소통 6 + 대항전 3) */
export const CREW_BADGES: readonly CrewBadgeDef[] = [
  /* ── 1) 규모·성장 (6종) ─────────────────────────────────────────────── */
  badge({ id: "size_5", name: "정식 출범 크루", category: "size", tier: "bronze", symbol: "users", mark: "5", markSub: "명", priority: 610, requirement: "승인된 정식 크루원 5명 이상", hint: "다섯 명이 모여 하나의 크루가 됐어요", rule: { kind: "member_count", count: 5 } }),
  badge({ id: "size_10", name: "10인 크루", category: "size", tier: "silver", symbol: "users", mark: "10", markSub: "명", priority: 720, requirement: "승인된 정식 크루원 10명 이상", hint: "두 자릿수 크루원이 함께 달립니다", rule: { kind: "member_count", count: 10 } }),
  badge({ id: "size_20", name: "20인 크루", category: "size", tier: "gold", symbol: "users", mark: "20", markSub: "명", priority: 800, requirement: "승인된 정식 크루원 20명 이상", hint: "지역을 대표하는 20인 크루", rule: { kind: "member_count", count: 20 } }),
  badge({ id: "size_30", name: "30인 크루", category: "size", tier: "gold", symbol: "users", mark: "30", markSub: "명", priority: 830, requirement: "승인된 정식 크루원 30명 이상", hint: "매주 정기런이 북적이는 30인 크루", rule: { kind: "member_count", count: 30 } }),
  badge({ id: "size_50", name: "50인 대형 크루", category: "size", tier: "platinum", symbol: "users", mark: "50", markSub: "명", priority: 900, requirement: "승인된 정식 크루원 50명 이상", hint: "지역 최대 규모를 노리는 50인 크루", rule: { kind: "member_count", count: 50 } }),
  badge({ id: "size_100", name: "100인 초대형 크루", category: "size", tier: "legend", symbol: "users", mark: "100", markSub: "명", priority: 1010, requirement: "승인된 정식 크루원 100명 이상", hint: "100명이 함께 달리는 전국급 초대형 크루", rule: { kind: "member_count", count: 100 } }),

  /* ── 2) 단체 월간 마일리지 (5종) ─────────────────────────────────────── */
  badge({ id: "month_300", name: "월 300km 크루", category: "monthly", tier: "bronze", shape: "hex", symbol: "road", mark: "300", markSub: "월간", priority: 620, requirement: "이번 달 크루 누적 인정 마일리지 300km 이상", hint: "크루 전체가 한 달에 300km를 넘게 달렸습니다", rule: { kind: "monthly_km", km: 300 } }),
  badge({ id: "month_500", name: "월 500km 크루", category: "monthly", tier: "silver", shape: "hex", symbol: "road", mark: "500", markSub: "월간", priority: 730, requirement: "이번 달 크루 누적 인정 마일리지 500km 이상", hint: "한 달 500km — 꾸준한 팀 볼륨", rule: { kind: "monthly_km", km: 500 } }),
  badge({ id: "month_1000", name: "월 1,000km 크루", category: "monthly", tier: "gold", shape: "hex", symbol: "road", mark: "1K", markSub: "월간", priority: 840, requirement: "이번 달 크루 누적 인정 마일리지 1,000km 이상", hint: "한 달에 천 킬로미터를 함께 채웠습니다", rule: { kind: "monthly_km", km: 1000 } }),
  badge({ id: "month_2000", name: "월 2,000km 크루", category: "monthly", tier: "platinum", shape: "hex", symbol: "road", mark: "2K", markSub: "월간", priority: 910, requirement: "이번 달 크루 누적 인정 마일리지 2,000km 이상", hint: "한 달 2,000km — 상위권 거리 볼륨", rule: { kind: "monthly_km", km: 2000 } }),
  badge({ id: "month_5000", name: "월 5,000km 크루", category: "monthly", tier: "legend", shape: "hex", symbol: "road", mark: "5K", markSub: "월간", priority: 1020, requirement: "이번 달 크루 누적 인정 마일리지 5,000km 이상", hint: "한 달 5,000km — 전국 최상위 크루의 영역", rule: { kind: "monthly_km", km: 5000 } }),

  /* ── 3) 단체 누적 마일리지 (4종) ─────────────────────────────────────── */
  badge({ id: "total_1000", name: "누적 1,000km 크루", category: "total", tier: "silver", shape: "hex", symbol: "road", mark: "1K", markSub: "누적", priority: 735, requirement: "크루 누적 인정 마일리지 1,000km 이상", hint: "크루가 함께 쌓은 첫 1,000km", rule: { kind: "total_km", km: 1000 } }),
  badge({ id: "total_5000", name: "누적 5,000km 크루", category: "total", tier: "gold", shape: "hex", symbol: "road", mark: "5K", markSub: "누적", priority: 845, requirement: "크루 누적 인정 마일리지 5,000km 이상", hint: "크루가 함께 쌓은 5,000km", rule: { kind: "total_km", km: 5000 } }),
  badge({ id: "total_10000", name: "누적 10,000km 크루", category: "total", tier: "platinum", shape: "hex", symbol: "road", mark: "10K", markSub: "누적", priority: 915, requirement: "크루 누적 인정 마일리지 10,000km 이상", hint: "지구 한 바퀴에 가까운 10,000km", rule: { kind: "total_km", km: 10000 } }),
  badge({ id: "total_50000", name: "누적 50,000km 크루", category: "total", tier: "legend", shape: "hex", symbol: "road", mark: "50K", markSub: "누적", priority: 1030, requirement: "크루 누적 인정 마일리지 50,000km 이상", hint: "50,000km — 역사가 쌓인 레전드 크루", rule: { kind: "total_km", km: 50000 } }),

  /* ── 4) 단체 대회 참가 & 엘리트 보유 (7종) ───────────────────────────── */
  badge({ id: "race_3", name: "단체 참전 3명", category: "race", tier: "bronze", shape: "shield", symbol: "flag", mark: "3", markSub: "명 참가", priority: 605, requirement: "같은 대회에 크루원 3명 이상 동시 참가 신청", hint: "같은 대회에 셋이 함께 출전합니다", rule: { kind: "race_together", count: 3 } }),
  badge({ id: "race_5", name: "단체 참전 5명", category: "race", tier: "silver", shape: "shield", symbol: "flag", mark: "5", markSub: "명 참가", priority: 715, requirement: "같은 대회에 크루원 5명 이상 동시 참가 신청", hint: "다섯 명이 같은 대회에서 함께 달립니다", rule: { kind: "race_together", count: 5 } }),
  badge({ id: "race_10", name: "단체 참전 10명", category: "race", tier: "gold", shape: "shield", symbol: "flag", mark: "10", markSub: "명 참가", priority: 825, requirement: "같은 대회에 크루원 10명 이상 동시 참가 신청", hint: "대회마다 10명 이상 출전하는 단체", rule: { kind: "race_together", count: 10 } }),
  badge({ id: "race_20", name: "단체 참전 20명", category: "race", tier: "platinum", shape: "shield", symbol: "flag", mark: "20", markSub: "명 참가", priority: 925, requirement: "같은 대회에 크루원 20명 이상 동시 참가 신청", hint: "같은 대회 20명 출전 — 대회를 점령하는 크루", rule: { kind: "race_together", count: 20 } }),
  badge({ id: "sub3_1", name: "Sub-3 엘리트 보유", category: "race", tier: "gold", shape: "shield", symbol: "stopwatch", mark: "1", markSub: "SUB-3", priority: 815, requirement: "크루 내 풀코스 Sub-3(3:00:00 미만) 주자 1명 이상", hint: "풀코스를 3시간 안에 달리는 엘리트를 보유한 크루", rule: { kind: "sub3", count: 1 } }),
  badge({ id: "sub3_3", name: "Sub-3 트리오", category: "race", tier: "platinum", shape: "shield", symbol: "stopwatch", mark: "3", markSub: "SUB-3", priority: 930, requirement: "크루 내 풀코스 Sub-3 주자 3명 이상", hint: "세 명의 Sub-3 주자가 함께 달립니다", rule: { kind: "sub3", count: 3 } }),
  badge({ id: "sub3_5", name: "Sub-3 엘리트 팀", category: "race", tier: "legend", shape: "shield", symbol: "stopwatch", mark: "5", markSub: "SUB-3", priority: 1040, requirement: "크루 내 풀코스 Sub-3 주자 5명 이상", hint: "다섯 명의 Sub-3 주자를 보유한 엘리트 크루", rule: { kind: "sub3", count: 5 } }),

  /* ── 5) 정기런·출석·소통 (6종) ───────────────────────────────────────── */
  badge({ id: "regular_5", name: "정기런 5회 개최", category: "activity", tier: "bronze", shape: "hex", symbol: "calendar", mark: "5", markSub: "정기런", priority: 615, requirement: "정기런 일정 5회 이상 진행", hint: "정기런이 다섯 번 열렸습니다", rule: { kind: "regular_runs", count: 5 } }),
  badge({ id: "regular_20", name: "정기런 20회 개최", category: "activity", tier: "gold", shape: "hex", symbol: "calendar", mark: "20", markSub: "정기런", priority: 820, requirement: "정기런 일정 20회 이상 진행", hint: "20번의 정기런 — 꾸준함 그 자체", rule: { kind: "regular_runs", count: 20 } }),
  badge({ id: "attendance_50", name: "크루 출석 50회", category: "activity", tier: "silver", shape: "hex", symbol: "users", mark: "50", markSub: "출석", priority: 725, requirement: "정기런 누적 출석 인정 50회 이상", hint: "크루원들이 정기런에 50번 출석했습니다", rule: { kind: "attendance", count: 50 } }),
  badge({ id: "attendance_200", name: "크루 출석 200회", category: "activity", tier: "platinum", shape: "hex", symbol: "users", mark: "200", markSub: "출석", priority: 920, requirement: "정기런 누적 출석 인정 200회 이상", hint: "200번의 출석 — 함께 달리는 습관", rule: { kind: "attendance", count: 200 } }),
  badge({ id: "posts_20", name: "게시판 20글", category: "activity", tier: "bronze", shape: "hex", symbol: "chat", mark: "20", markSub: "게시글", priority: 625, requirement: "크루 게시판 글 20건 이상", hint: "크루 게시판에 이야기가 20개 쌓였습니다", rule: { kind: "posts", count: 20 } }),
  badge({ id: "posts_100", name: "게시판 100글", category: "activity", tier: "gold", shape: "hex", symbol: "chat", mark: "100", markSub: "게시글", priority: 835, requirement: "크루 게시판 글 100건 이상", hint: "100개의 글 — 활발하게 소통하는 크루", rule: { kind: "posts", count: 100 } }),

  /* ── 6) 크루대항전 (3종) ─────────────────────────────────────────────── */
  badge({ id: "battle_first", name: "대항전 첫 참전", category: "battle", tier: "silver", shape: "shield", symbol: "flag", priority: 705, requirement: "크루대항전 시즌에 1회 이상 참전", hint: "첫 크루대항전에 깃발을 꽂았습니다", rule: { kind: "season_participated" } }),
  badge({ id: "battle_top3", name: "시즌 TOP 3", category: "battle", tier: "platinum", shape: "medal", symbol: "trophy", priority: 935, requirement: "크루대항전 시즌 최종 3위 이내 입상", hint: "시즌 포디움에 오른 크루", rule: { kind: "season_top3" } }),
  badge({ id: "battle_champion", name: "시즌 챔피언", category: "battle", tier: "legend", shape: "medal", symbol: "trophy", priority: 1100, requirement: "크루대항전 시즌 최종 1위(우승)", hint: "크루대항전 시즌 최종 우승 크루", rule: { kind: "season_champion" } }),
];

export const CREW_BADGE_MAP: Record<string, CrewBadgeDef> = Object.fromEntries(
  CREW_BADGES.map((b) => [b.id, b]),
);

export type CrewBadgeStats = {
  /** 승인된 정식 크루원 수 */
  memberCount: number;
  /** 이번 달(KST) 크루 누적 인정 마일리지 */
  monthlyKm: number;
  /** 크루 누적 인정 마일리지 */
  totalKm: number;
  /** 같은 대회 동시 참가 최대 크루원 수 */
  maxRaceTogether: number;
  /** 위 최대 참가 대회 이름 (알 수 있을 때) */
  maxRaceTogetherLabel: string | null;
  /** 크루 내 공식 Sub-3 주자 수 (pb_full 또는 공식 풀코스 기록 3:00:00 미만) */
  sub3Count: number;
  /** 정기런 일정 진행(개최) 횟수 */
  regularRunCount: number;
  /** 정기런 누적 출석 인정 횟수 */
  attendanceCount: number;
  /** 크루 게시판 글 수 */
  postCount: number;
  /** 크루대항전 참전 여부 */
  seasonParticipated: boolean;
  /** 크루대항전 참전 시즌 수 */
  seasonCount: number;
  /** 종료 시즌 최고 최종 순위 (없으면 null) */
  bestSeasonRank: number | null;
  /** 시즌 TOP 3 입상 횟수 */
  top3Count: number;
  /** 시즌 최종 1위(우승) 횟수 */
  championCount: number;
};

export type CrewBadgeResult = CrewBadgeDef & {
  earned: boolean;
  /** 0~100 */
  progressPct: number;
  /** 진행 상황 한 줄 */
  progressLabel: string;
  /** 접힘 요약용 짧은 진행 */
  progressShort: string;
  /** 획득 시 달성 요약 */
  achievedLabel: string | null;
};

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function pct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(99, Math.round(n)));
}

function kmText(n: number): string {
  const r = round1(n);
  return Number.isInteger(r) ? r.toLocaleString("ko-KR") : r.toFixed(1);
}

/** 크루 실데이터 통계로 31종 뱃지를 즉시 판정한다 */
export function evaluateCrewBadges(stats: CrewBadgeStats): CrewBadgeResult[] {
  const results: CrewBadgeResult[] = [];

  for (const def of CREW_BADGES) {
    const rule = def.rule;
    let earned = false;
    let progressPct = 0;
    let progressLabel = "";
    let progressShort = "";
    let achievedLabel: string | null = null;

    switch (rule.kind) {
      case "member_count": {
        const n = stats.memberCount;
        earned = n >= rule.count;
        progressPct = earned ? 100 : pct((n / rule.count) * 100);
        progressLabel = earned
          ? `승인 크루원 ${n}명`
          : `승인 크루원 ${n} / ${rule.count}명 · ${Math.max(0, rule.count - n)}명 더 모으면 획득`;
        progressShort = `${n} / ${rule.count}명`;
        achievedLabel = earned ? `승인 크루원 ${n}명` : null;
        break;
      }
      case "monthly_km": {
        const km = stats.monthlyKm;
        earned = km >= rule.km;
        progressPct = earned ? 100 : pct((km / rule.km) * 100);
        progressLabel = earned
          ? `이번 달 ${kmText(km)}km 달성`
          : `이번 달 ${kmText(km)} / ${rule.km.toLocaleString("ko-KR")}km · ${kmText(Math.max(0, rule.km - km))}km 남음`;
        progressShort = `${kmText(km)}/${rule.km.toLocaleString("ko-KR")}km`;
        achievedLabel = earned ? `이번 달 ${kmText(km)}km` : null;
        break;
      }
      case "total_km": {
        const km = stats.totalKm;
        earned = km >= rule.km;
        progressPct = earned ? 100 : pct((km / rule.km) * 100);
        progressLabel = earned
          ? `크루 누적 ${kmText(km)}km`
          : `누적 ${kmText(km)} / ${rule.km.toLocaleString("ko-KR")}km · ${kmText(Math.max(0, rule.km - km))}km 남음`;
        progressShort = `${kmText(km)}/${rule.km.toLocaleString("ko-KR")}km`;
        achievedLabel = earned ? `크루 누적 ${kmText(km)}km` : null;
        break;
      }
      case "race_together": {
        const n = stats.maxRaceTogether;
        earned = n >= rule.count;
        progressPct = earned ? 100 : pct((n / rule.count) * 100);
        if (earned) {
          achievedLabel = stats.maxRaceTogetherLabel
            ? `같은 대회 최다 ${n}명 (${stats.maxRaceTogetherLabel})`
            : `같은 대회 최다 ${n}명 참가`;
          progressLabel = achievedLabel;
        } else if (n > 0) {
          progressLabel = `같은 대회 최다 ${n}명 참가${stats.maxRaceTogetherLabel ? ` (${stats.maxRaceTogetherLabel})` : ""} · ${rule.count}명까지 ${rule.count - n}명`;
        } else {
          progressLabel = "대회 참가 신청 기록 없음";
        }
        progressShort = `${n} / ${rule.count}명`;
        break;
      }
      case "sub3": {
        const n = stats.sub3Count;
        earned = n >= rule.count;
        progressPct = earned ? 100 : pct((n / rule.count) * 100);
        progressLabel = earned
          ? `크루 내 Sub-3 주자 ${n}명`
          : `Sub-3 주자 ${n} / ${rule.count}명 · ${Math.max(0, rule.count - n)}명 더 필요`;
        progressShort = `${n} / ${rule.count}명`;
        achievedLabel = earned ? `Sub-3 주자 ${n}명 보유` : null;
        break;
      }
      case "regular_runs": {
        const n = stats.regularRunCount;
        earned = n >= rule.count;
        progressPct = earned ? 100 : pct((n / rule.count) * 100);
        progressLabel = earned
          ? `정기런 ${n}회 개최`
          : `정기런 ${n} / ${rule.count}회 · ${Math.max(0, rule.count - n)}회 더 진행하면 획득`;
        progressShort = `${n} / ${rule.count}회`;
        achievedLabel = earned ? `정기런 ${n}회` : null;
        break;
      }
      case "attendance": {
        const n = stats.attendanceCount;
        earned = n >= rule.count;
        progressPct = earned ? 100 : pct((n / rule.count) * 100);
        progressLabel = earned
          ? `정기런 누적 출석 ${n}회`
          : `누적 출석 ${n} / ${rule.count}회`;
        progressShort = `${n} / ${rule.count}회`;
        achievedLabel = earned ? `누적 출석 ${n}회` : null;
        break;
      }
      case "posts": {
        const n = stats.postCount;
        earned = n >= rule.count;
        progressPct = earned ? 100 : pct((n / rule.count) * 100);
        progressLabel = earned
          ? `크루 게시판 글 ${n}건`
          : `게시판 글 ${n} / ${rule.count}건`;
        progressShort = `${n} / ${rule.count}건`;
        achievedLabel = earned ? `게시판 글 ${n}건` : null;
        break;
      }
      case "season_participated": {
        earned = stats.seasonParticipated;
        progressPct = earned ? 100 : 0;
        progressLabel = earned
          ? `크루대항전 ${stats.seasonCount}회 참전`
          : "아직 크루대항전 참전 기록 없음";
        progressShort = earned ? `${stats.seasonCount}회 참전` : "미참전";
        achievedLabel = earned ? `크루대항전 첫 참전` : null;
        break;
      }
      case "season_top3": {
        earned = stats.top3Count > 0;
        progressPct = earned ? 100 : stats.bestSeasonRank ? pct(((stats.seasonCount - stats.top3Count) / Math.max(stats.seasonCount, 1)) * 100) : 0;
        progressLabel = earned
          ? `시즌 최고 ${stats.bestSeasonRank}위 · TOP 3 ${stats.top3Count}회`
          : stats.bestSeasonRank
            ? `최고 시즌 성적 ${stats.bestSeasonRank}위 · TOP 3 진입까지 ${Math.max(0, stats.bestSeasonRank - 3)}계단`
            : "아직 종료된 시즌 성적 없음";
        progressShort = stats.bestSeasonRank ? `최고 ${stats.bestSeasonRank}위` : "순위 없음";
        achievedLabel = earned ? `시즌 최고 ${stats.bestSeasonRank}위` : null;
        break;
      }
      case "season_champion": {
        earned = stats.championCount > 0;
        progressPct = earned ? 100 : 0;
        progressLabel = earned
          ? `시즌 최종 1위 · 우승 ${stats.championCount}회`
          : stats.bestSeasonRank
            ? `최고 시즌 성적 ${stats.bestSeasonRank}위 · 우승까지 ${Math.max(0, stats.bestSeasonRank - 1)}계단`
            : "아직 시즌 우승 기록 없음";
        progressShort = earned ? `우승 ${stats.championCount}회` : stats.bestSeasonRank ? `최고 ${stats.bestSeasonRank}위` : "우승 없음";
        achievedLabel = earned ? `시즌 챔피언 ${stats.championCount}회` : null;
        break;
      }
    }

    results.push({
      ...def,
      earned,
      progressPct: earned ? 100 : Math.max(0, Math.min(99, progressPct)),
      progressLabel,
      progressShort,
      achievedLabel,
    });
  }

  return results;
}

/** 대표 획득 크루 뱃지 — priority(상위 등급·대표성) 순으로 최대 N개 */
export function pickTopEarnedCrewBadges(badges: CrewBadgeResult[], max = 3): CrewBadgeResult[] {
  return badges
    .filter((b) => b.earned)
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))
    .slice(0, max);
}

export function countEarnedCrewBadges(badges: CrewBadgeResult[]): number {
  return badges.filter((b) => b.earned).length;
}

/** 다음 목표 티저 — 미획득 중 진행률이 가장 높은 뱃지 (동률이면 쉬운 등급 우선) */
export function pickNextGoalCrewBadge(badges: CrewBadgeResult[]): CrewBadgeResult | null {
  const locked = badges.filter((b) => !b.earned);
  if (locked.length === 0) return null;
  return (
    [...locked].sort(
      (a, b) => b.progressPct - a.progressPct || a.priority - b.priority || a.id.localeCompare(b.id),
    )[0] ?? null
  );
}

/** 빈 통계 (조회 실패 시에도 화면이 깨지지 않도록) */
export const EMPTY_CREW_BADGE_STATS: CrewBadgeStats = {
  memberCount: 0,
  monthlyKm: 0,
  totalKm: 0,
  maxRaceTogether: 0,
  maxRaceTogetherLabel: null,
  sub3Count: 0,
  regularRunCount: 0,
  attendanceCount: 0,
  postCount: 0,
  seasonParticipated: false,
  seasonCount: 0,
  bestSeasonRank: null,
  top3Count: 0,
  championCount: 0,
};
