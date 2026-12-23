/**
 * 크루원(CrewOne) MY CREW 카드 — 마일리지 창 색상 테마 10종 & 크루 대형 미션 해금 (클라이언트·서버 공용 순수 로직)
 *
 *  · 기본 열림 3종 : white(클린 화이트·기본값) · sky(스카이 블루) · mint(민트 프레시)
 *  · 크루 미션 해금 7종 (난이도↑ = 디자인 완성도↑)
 *      sunset   (선셋 코랄)    — 크루원 5명 이상
 *      lavender (라벤더 미스트) — 정기런 누적 출석 20회
 *      ocean    (딥 오션)      — 크루 누적 마일리지 500km
 *      navy     (네이비 펄스)   — 크루 누적 마일리지 1,000km
 *      gold     (샴페인 골드)   — 크루 뱃지 5개 이상 획득
 *      aurora   (오로라)       — 크루 누적 마일리지 3,000km
 *      obsidian (옵시디언 블랙) — 크루 누적 마일리지 10,000km
 *  · 저장은 crews.card_customization JSONB 의 `mileageTheme` 필드 (DB 마이그레이션 없음)
 *  · 서버(/api/crew/card-style)가 이 모듈로 실제 크루 미션 달성 여부 + adminUnlockAll 을 함께 검증한다.
 */

export type CrewMileageThemeId =
  | "white"
  | "sky"
  | "mint"
  | "sunset"
  | "lavender"
  | "ocean"
  | "navy"
  | "gold"
  | "aurora"
  | "obsidian";

export const DEFAULT_CREW_MILEAGE_THEME_ID: CrewMileageThemeId = "white";

export type CrewMileageThemeMetric = "members" | "attendance" | "totalKm" | "crewBadges";

export type CrewMileageMission = {
  metric: CrewMileageThemeMetric;
  target: number;
  /** 해금 미션 한 줄 (예: "크루 누적 마일리지 500km") */
  label: string;
  /** 칩·요약용 짧은 표기 (예: "누적 500km") */
  short: string;
};

export type CrewMileageMissionStats = {
  memberCount?: number;
  attendanceCount?: number;
  totalKm?: number;
  earnedBadges?: number;
  /** 운영자(총관리자) 꾸미기 전체 해금(테스터 혜택) — 10종 모두 즉시 열림 */
  unlockAll?: boolean;
};

export type CrewMileageTheme = {
  id: CrewMileageThemeId;
  label: string;
  desc: string;
  /** 다크 테마(네이비·옵시디언) — 화이트/플래티넘 텍스트로 명암비 확보 */
  dark: boolean;
  /** null 이면 기본 열림(미션 없음) */
  mission: CrewMileageMission | null;
  /* ── 마일리지 창(박스) ── */
  boxBackground: string;
  boxBorder: string;
  boxShadow: string;
  /* ── 텍스트 ── */
  labelColor: string;
  subColor: string;
  targetColor: string;
  kmColor: string;
  pctColor: string;
  doneColor: string;
  /* ── 게이지 바 ── */
  trackColor: string;
  barBackground: string;
  barGlow: string;
};

export const CREW_MILEAGE_THEMES: readonly CrewMileageTheme[] = [
  /* ── 기본 열림 3종 ─────────────────────────────────────────────── */
  {
    id: "white",
    label: "클린 화이트",
    desc: "화이트 배경에 블루 게이지 — 기본",
    dark: false,
    mission: null,
    boxBackground: "rgba(255,255,255,0.88)",
    boxBorder: "#e0f2fe",
    boxShadow: "0 1px 2px rgba(15,23,42,0.04)",
    labelColor: "#64748b",
    subColor: "#64748b",
    targetColor: "#0f172a",
    kmColor: "#059669",
    pctColor: "#2563eb",
    doneColor: "#059669",
    trackColor: "#e0f2fe",
    barBackground: "linear-gradient(90deg, #38bdf8, #3b82f6, #6366f1)",
    barGlow: "none",
  },
  {
    id: "sky",
    label: "스카이 블루",
    desc: "부드러운 아이스블루 배경 + 시원한 블루-시안 게이지",
    dark: false,
    mission: null,
    boxBackground: "linear-gradient(135deg, rgba(224,242,254,0.94) 0%, rgba(219,234,254,0.9) 100%)",
    boxBorder: "#7dd3fc",
    boxShadow: "0 6px 16px -12px rgba(14,165,233,0.55)",
    labelColor: "#0369a1",
    subColor: "#0284c7",
    targetColor: "#0c4a6e",
    kmColor: "#1d4ed8",
    pctColor: "#0891b2",
    doneColor: "#047857",
    trackColor: "#bae6fd",
    barBackground: "linear-gradient(90deg, #2563eb, #38bdf8, #22d3ee)",
    barGlow: "0 0 10px rgba(56,189,248,0.45)",
  },
  {
    id: "mint",
    label: "민트 프레시",
    desc: "맑은 민트 배경 + 에메랄드-티얼 게이지",
    dark: false,
    mission: null,
    boxBackground: "linear-gradient(135deg, rgba(236,253,245,0.95) 0%, rgba(209,250,229,0.9) 100%)",
    boxBorder: "#6ee7b7",
    boxShadow: "0 6px 16px -12px rgba(16,185,129,0.5)",
    labelColor: "#047857",
    subColor: "#059669",
    targetColor: "#064e3b",
    kmColor: "#047857",
    pctColor: "#0d9488",
    doneColor: "#047857",
    trackColor: "#a7f3d0",
    barBackground: "linear-gradient(90deg, #10b981, #14b8a6, #06b6d4)",
    barGlow: "0 0 8px rgba(20,184,166,0.35)",
  },

  /* ── 크루 대형 미션 해금 7종 ──────────────────────────────────── */
  {
    id: "sunset",
    label: "선셋 코랄",
    desc: "피치-코랄 그라데이션 + 앰버-코랄 게이지",
    dark: false,
    mission: { metric: "members", target: 5, label: "크루원 5명 이상", short: "크루원 5명" },
    boxBackground:
      "linear-gradient(135deg, rgba(255,247,237,0.96) 0%, rgba(255,228,230,0.93) 60%, rgba(254,215,170,0.93) 100%)",
    boxBorder: "#fdba74",
    boxShadow: "0 6px 18px -12px rgba(249,115,22,0.55)",
    labelColor: "#c2410c",
    subColor: "#9a3412",
    targetColor: "#7c2d12",
    kmColor: "#be123c",
    pctColor: "#ea580c",
    doneColor: "#047857",
    trackColor: "#fed7aa",
    barBackground: "linear-gradient(90deg, #fbbf24, #fb923c, #f43f5e)",
    barGlow: "0 0 10px rgba(251,146,60,0.45)",
  },
  {
    id: "lavender",
    label: "라벤더 미스트",
    desc: "소프트 라벤더 틴트 + 바이올렛-블루 게이지",
    dark: false,
    mission: { metric: "attendance", target: 20, label: "정기런 누적 출석 20회", short: "출석 20회" },
    boxBackground: "linear-gradient(135deg, rgba(245,243,255,0.96) 0%, rgba(237,233,254,0.93) 100%)",
    boxBorder: "#c4b5fd",
    boxShadow: "0 6px 18px -12px rgba(139,92,246,0.55)",
    labelColor: "#6d28d9",
    subColor: "#7c3aed",
    targetColor: "#4c1d95",
    kmColor: "#6d28d9",
    pctColor: "#4f46e5",
    doneColor: "#047857",
    trackColor: "#ddd6fe",
    barBackground: "linear-gradient(90deg, #8b5cf6, #6366f1, #3b82f6)",
    barGlow: "0 0 10px rgba(139,92,246,0.45)",
  },
  {
    id: "ocean",
    label: "딥 오션",
    desc: "시원한 블루-슬레이트 틴트 + 사파이어-시안 게이지",
    dark: false,
    mission: { metric: "totalKm", target: 500, label: "크루 누적 마일리지 500km", short: "누적 500km" },
    boxBackground:
      "linear-gradient(135deg, rgba(240,249,255,0.96) 0%, rgba(219,234,254,0.93) 55%, rgba(203,213,225,0.9) 100%)",
    boxBorder: "#93c5fd",
    boxShadow: "0 6px 20px -12px rgba(29,78,216,0.55)",
    labelColor: "#1d4ed8",
    subColor: "#1e40af",
    targetColor: "#1e3a8a",
    kmColor: "#0369a1",
    pctColor: "#1d4ed8",
    doneColor: "#047857",
    trackColor: "#bfdbfe",
    barBackground: "linear-gradient(90deg, #1d4ed8, #2563eb, #06b6d4)",
    barGlow: "0 0 10px rgba(37,99,235,0.45)",
  },
  {
    id: "navy",
    label: "네이비 펄스",
    desc: "다크 네이비 카드 + 일렉트릭 블루·시안 게이지",
    dark: true,
    mission: { metric: "totalKm", target: 1000, label: "크루 누적 마일리지 1,000km", short: "누적 1,000km" },
    boxBackground:
      "linear-gradient(135deg, rgba(15,23,42,0.95) 0%, rgba(30,41,59,0.94) 55%, rgba(23,37,84,0.94) 100%)",
    boxBorder: "rgba(96,165,250,0.55)",
    boxShadow: "0 10px 26px -14px rgba(2,6,23,0.85), inset 0 1px 0 rgba(148,163,184,0.25)",
    labelColor: "#93c5fd",
    subColor: "#cbd5e1",
    targetColor: "#f8fafc",
    kmColor: "#7dd3fc",
    pctColor: "#60a5fa",
    doneColor: "#6ee7b7",
    trackColor: "rgba(148,163,184,0.28)",
    barBackground: "linear-gradient(90deg, #3b82f6, #22d3ee, #818cf8)",
    barGlow: "0 0 12px rgba(56,189,248,0.55)",
  },
  {
    id: "gold",
    label: "샴페인 골드",
    desc: "럭셔리 아이보리-골드 틴트 + 메탈릭 앰버·골드 게이지",
    dark: false,
    mission: { metric: "crewBadges", target: 5, label: "크루 뱃지 5개 이상 획득", short: "뱃지 5개" },
    boxBackground:
      "linear-gradient(135deg, rgba(255,251,235,0.97) 0%, rgba(254,243,199,0.94) 55%, rgba(253,230,138,0.92) 100%)",
    boxBorder: "#fbbf24",
    boxShadow: "0 8px 22px -12px rgba(217,119,6,0.6), inset 0 1px 0 rgba(255,255,255,0.7)",
    labelColor: "#92400e",
    subColor: "#a16207",
    targetColor: "#78350f",
    kmColor: "#b45309",
    pctColor: "#92400e",
    doneColor: "#047857",
    trackColor: "#fde68a",
    barBackground: "linear-gradient(90deg, #d97706, #f59e0b 40%, #fde68a 55%, #d97706)",
    barGlow: "0 0 10px rgba(245,158,11,0.5)",
  },
  {
    id: "aurora",
    label: "오로라",
    desc: "블루·민트·바이올렛 오로라 + 오로라 게이지",
    dark: false,
    mission: { metric: "totalKm", target: 3000, label: "크루 누적 마일리지 3,000km", short: "누적 3,000km" },
    boxBackground:
      "linear-gradient(135deg, rgba(224,242,254,0.96) 0%, rgba(204,251,241,0.93) 30%, rgba(221,214,254,0.93) 65%, rgba(250,232,255,0.93) 100%)",
    boxBorder: "#a5b4fc",
    boxShadow: "0 8px 24px -12px rgba(124,58,237,0.5), 0 0 0 1px rgba(103,232,249,0.35)",
    labelColor: "#4338ca",
    subColor: "#6d28d9",
    targetColor: "#312e81",
    kmColor: "#0f766e",
    pctColor: "#7c3aed",
    doneColor: "#047857",
    trackColor: "rgba(165,180,252,0.45)",
    barBackground: "linear-gradient(90deg, #22d3ee, #34d399, #a78bfa, #f472b6)",
    barGlow: "0 0 14px rgba(167,139,250,0.55)",
  },
  {
    id: "obsidian",
    label: "옵시디언 블랙",
    desc: "매트 블랙 카드 + 플래티넘·블루 엣지 게이지",
    dark: true,
    mission: { metric: "totalKm", target: 10000, label: "크루 누적 마일리지 10,000km", short: "누적 10,000km" },
    boxBackground:
      "linear-gradient(135deg, rgba(9,9,11,0.97) 0%, rgba(24,24,27,0.96) 55%, rgba(30,27,75,0.95) 100%)",
    boxBorder: "rgba(226,232,240,0.42)",
    boxShadow:
      "0 12px 30px -14px rgba(0,0,0,0.9), inset 0 1px 0 rgba(255,255,255,0.14), 0 0 0 1px rgba(226,232,240,0.08)",
    labelColor: "#e2e8f0",
    subColor: "#94a3b8",
    targetColor: "#ffffff",
    kmColor: "#e2e8f0",
    pctColor: "#a5b4fc",
    doneColor: "#6ee7b7",
    trackColor: "rgba(148,163,184,0.26)",
    barBackground: "linear-gradient(90deg, #e2e8f0, #93c5fd 45%, #6366f1)",
    barGlow: "0 0 14px rgba(147,197,253,0.55)",
  },
] as const;

export const CREW_MILEAGE_UNLOCKABLE_COUNT = CREW_MILEAGE_THEMES.filter((t) => t.mission !== null).length;

export function isCrewMileageThemeId(raw: unknown): raw is CrewMileageThemeId {
  return typeof raw === "string" && CREW_MILEAGE_THEMES.some((t) => t.id === raw);
}

export function normalizeCrewMileageThemeId(raw: unknown): CrewMileageThemeId {
  return isCrewMileageThemeId(raw) ? raw : DEFAULT_CREW_MILEAGE_THEME_ID;
}

export function getCrewMileageTheme(id: string | null | undefined): CrewMileageTheme {
  return CREW_MILEAGE_THEMES.find((t) => t.id === id) ?? CREW_MILEAGE_THEMES[0];
}

const METRIC_UNIT: Record<CrewMileageThemeMetric, string> = {
  members: "명",
  attendance: "회",
  totalKm: "km",
  crewBadges: "개",
};

function metricCurrent(metric: CrewMileageThemeMetric, stats: CrewMileageMissionStats): number {
  const raw =
    metric === "members"
      ? stats.memberCount
      : metric === "attendance"
        ? stats.attendanceCount
        : metric === "totalKm"
          ? stats.totalKm
          : stats.earnedBadges;
  const n = Number(raw ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function formatMetricValue(metric: CrewMileageThemeMetric, value: number, isTarget = false): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  if (metric === "totalKm") {
    if (isTarget || safe >= 100) return Math.round(safe).toLocaleString("en-US");
    return (Math.round(safe * 10) / 10).toLocaleString("en-US", { maximumFractionDigits: 1 });
  }
  return Math.round(safe).toLocaleString("en-US");
}

export type CrewMileageThemeProgress = {
  /** 미션 달성(또는 unlockAll)으로 열림 */
  unlocked: boolean;
  /** 기본 열림 테마(미션 없음)는 isDefault=true */
  isDefault: boolean;
  current: number;
  target: number;
  /** 0~100 */
  pct: number;
  unit: string;
  currentText: string;
  targetText: string;
  label: string;
  short: string;
};

export function crewMileageThemeProgress(
  theme: CrewMileageTheme,
  stats: CrewMileageMissionStats,
): CrewMileageThemeProgress {
  if (!theme.mission) {
    return {
      unlocked: true,
      isDefault: true,
      current: 0,
      target: 0,
      pct: 100,
      unit: "",
      currentText: "",
      targetText: "",
      label: "",
      short: "",
    };
  }
  const { metric, target } = theme.mission;
  const current = metricCurrent(metric, stats);
  const pct = target > 0 ? Math.max(0, Math.min(100, Math.round((current / target) * 100))) : 0;
  const unlocked = stats.unlockAll === true || current >= target;
  return {
    unlocked,
    isDefault: false,
    current,
    target,
    pct,
    unit: METRIC_UNIT[metric],
    currentText: formatMetricValue(metric, current),
    targetText: formatMetricValue(metric, target, true),
    label: theme.mission.label,
    short: theme.mission.short,
  };
}

export function isCrewMileageThemeUnlocked(theme: CrewMileageTheme, stats: CrewMileageMissionStats): boolean {
  return crewMileageThemeProgress(theme, stats).unlocked;
}

/** 잠긴 테마는 기본값(클린 화이트)으로 되돌려 실제 표시용 테마 id 를 계산한다 */
export function resolveCrewMileageThemeId(
  id: string | null | undefined,
  stats: CrewMileageMissionStats,
): CrewMileageThemeId {
  const theme = getCrewMileageTheme(id);
  return isCrewMileageThemeUnlocked(theme, stats) ? theme.id : DEFAULT_CREW_MILEAGE_THEME_ID;
}
