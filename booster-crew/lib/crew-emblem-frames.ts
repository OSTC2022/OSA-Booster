/**
 * 크루원(CrewOne) 광장 원형 크루 엠블럼 테두리 — 크루 업적 해금형 프리셋 12종 (클라이언트·서버 공용 순수 로직)
 *
 *  · 기본(항상 무료) 2종
 *      default  (클래식 화이트) — 기존 기본 화이트 링
 *      crewone  (크루원 블루)   — 크루원 로열 블루 그라데이션
 *  · 업적 해금 10종 — 전부 실제 DB 지표로 100% 자동 판정 (수동 조작 없음)
 *      mint     (민트 에메랄드)  — 크루원 5명 이상
 *      sky      (스카이 블루)    — 크루원 10명 이상
 *      royal    (로열 퍼플)      — 크루원 15명 이상
 *      coral    (코랄 오렌지)    — 크루 누적 50km 이상
 *      gold     (선셋 골드)      — 크루 누적 500km 이상
 *      aurora   (오로라)         — 크루 누적 1,000km 이상
 *      rose     (로즈 핑크)      — 정기런 1회 이상 개최
 *      navy     (딥 네이비)      — 크루 뱃지 3개 이상
 *      prism    (프리즘 실버)    — 크루 뱃지 5개 이상
 *      champion (챔피언 골드)    — 활성 점수 TOP 3 진입
 *  · 저장은 crews.emblem_frame TEXT (null = 자동: 기존처럼 TOP 3 골드 → 목표 달성 글로우 → 기본 화이트)
 *  · 잠긴 프리셋은 미리보기만 가능하고 저장은 서버(/api/crew/emblem-frame)가 재검증해 403 으로 차단한다.
 *  · 운영자 꾸미기 전체 해금(card_customization.adminUnlockAll === true)이면 12종 모두 열린다.
 */

export type CrewEmblemFrameId =
  | "default"
  | "crewone"
  | "mint"
  | "sky"
  | "royal"
  | "coral"
  | "gold"
  | "aurora"
  | "rose"
  | "navy"
  | "prism"
  | "champion";

/** 화면 표시 전용(선택 불가) — 저장값이 없을 때 기존 자동 글로우를 그대로 그리기 위한 내부 스타일 id */
export type CrewEmblemVisualId = CrewEmblemFrameId | "auto-gold" | "auto-blue";

export type CrewEmblemFrameMetric = "members" | "totalKm" | "regularRuns" | "badges" | "top3";

export type CrewEmblemFrameMission = {
  metric: CrewEmblemFrameMetric;
  target: number;
  /** 해금 조건 한 줄 (예: "크루원 10명 이상") */
  label: string;
  /** 칩·카드용 짧은 표기 (예: "크루원 10명") */
  short: string;
  unit: string;
};

export type CrewEmblemFrameDef = {
  id: CrewEmblemFrameId;
  label: string;
  desc: string;
  /** null 이면 항상 무료(기본 열림) */
  mission: CrewEmblemFrameMission | null;
  /** 원형 링(바깥 3px 띠) CSS background */
  ringBackground: string;
  /** 원형 링 CSS box-shadow (테두리 하이라이트 + 은은한 그림자) */
  ringShadow: string;
  /** 미리보기 스와치용 대표 색 */
  swatch: string;
};

export type CrewEmblemStats = {
  /** 승인된 정식 크루원 수 */
  memberCount?: number | null;
  /** 크루 누적 인정 마일리지(km) */
  totalKm?: number | null;
  /** 정기런 개최 횟수(오늘까지 노출된 정기런 일정) */
  regularRunCount?: number | null;
  /** 정기런 누적 출석 인정 횟수 */
  attendanceCount?: number | null;
  /** 획득한 크루 뱃지 수(31종 중) */
  earnedBadges?: number | null;
  /** 활성 점수 순위 (1 = 최고). 모르면 null */
  scoreRank?: number | null;
  /** 전체 승인 크루 수 */
  totalCrews?: number | null;
  /** 운영자(총관리자) 꾸미기 전체 해금(테스터 혜택) — 모든 프리셋 열림 */
  unlockAll?: boolean;
};

export const DEFAULT_CREW_EMBLEM_FRAME_ID: CrewEmblemFrameId = "default";

export const CREW_EMBLEM_FRAMES: readonly CrewEmblemFrameDef[] = [
  /* ── 기본(항상 무료) 2종 ─────────────────────────────────────── */
  {
    id: "default",
    label: "클래식 화이트",
    desc: "깔끔한 기본 화이트 링",
    mission: null,
    ringBackground: "#ffffff",
    ringShadow: "0 0 0 1px #e0f2fe, 0 10px 22px -14px rgba(37,99,235,0.5)",
    swatch: "#f8fafc",
  },
  {
    id: "crewone",
    label: "크루원 블루",
    desc: "크루원 로열 블루 그라데이션",
    mission: null,
    ringBackground: "linear-gradient(135deg, #60a5fa 0%, #2563eb 55%, #1d4ed8 100%)",
    ringShadow: "0 10px 22px -12px rgba(37,99,235,0.65)",
    swatch: "#2563eb",
  },

  /* ── 업적 해금 10종 ──────────────────────────────────────────── */
  {
    id: "mint",
    label: "민트 에메랄드",
    desc: "상쾌한 민트-에메랄드 링",
    mission: { metric: "members", target: 5, label: "크루원 5명 이상", short: "크루원 5명", unit: "명" },
    ringBackground: "linear-gradient(135deg, #6ee7b7 0%, #10b981 55%, #0f766e 100%)",
    ringShadow: "0 10px 22px -12px rgba(16,185,129,0.65)",
    swatch: "#10b981",
  },
  {
    id: "sky",
    label: "스카이 블루",
    desc: "맑은 하늘빛 스카이 링",
    mission: { metric: "members", target: 10, label: "크루원 10명 이상", short: "크루원 10명", unit: "명" },
    ringBackground: "linear-gradient(135deg, #7dd3fc 0%, #38bdf8 50%, #2563eb 100%)",
    ringShadow: "0 10px 22px -12px rgba(14,165,233,0.65)",
    swatch: "#38bdf8",
  },
  {
    id: "royal",
    label: "로열 퍼플",
    desc: "깊이 있는 로열 퍼플 링",
    mission: { metric: "members", target: 15, label: "크루원 15명 이상", short: "크루원 15명", unit: "명" },
    ringBackground: "linear-gradient(135deg, #c4b5fd 0%, #8b5cf6 55%, #5b21b6 100%)",
    ringShadow: "0 10px 22px -12px rgba(139,92,246,0.65)",
    swatch: "#8b5cf6",
  },
  {
    id: "coral",
    label: "코랄 오렌지",
    desc: "따뜻한 코랄-오렌지 링",
    mission: { metric: "totalKm", target: 50, label: "크루 누적 50km 이상", short: "누적 50km", unit: "km" },
    ringBackground: "linear-gradient(135deg, #fdba74 0%, #fb923c 55%, #f43f5e 100%)",
    ringShadow: "0 10px 22px -12px rgba(251,146,60,0.65)",
    swatch: "#fb923c",
  },
  {
    id: "gold",
    label: "선셋 골드",
    desc: "노을빛 선셋 골드 링",
    mission: { metric: "totalKm", target: 500, label: "크루 누적 500km 이상", short: "누적 500km", unit: "km" },
    ringBackground: "linear-gradient(135deg, #fef08a 0%, #fbbf24 55%, #d97706 100%)",
    ringShadow: "0 10px 22px -12px rgba(245,158,11,0.65)",
    swatch: "#fbbf24",
  },
  {
    id: "aurora",
    label: "오로라",
    desc: "여섯 빛깔 오로라 그라데이션 링",
    mission: { metric: "totalKm", target: 1000, label: "크루 누적 1,000km 이상", short: "누적 1,000km", unit: "km" },
    ringBackground:
      "conic-gradient(from 210deg, #22d3ee, #a78bfa, #f472b6, #facc15, #34d399, #22d3ee)",
    ringShadow: "0 10px 24px -12px rgba(167,139,250,0.7)",
    swatch: "#a78bfa",
  },
  {
    id: "rose",
    label: "로즈 핑크",
    desc: "생기 있는 로즈-핑크 링",
    mission: { metric: "regularRuns", target: 1, label: "정기런 1회 이상 개최", short: "정기런 1회", unit: "회" },
    ringBackground: "linear-gradient(135deg, #fbcfe8 0%, #f472b6 55%, #be185d 100%)",
    ringShadow: "0 10px 22px -12px rgba(244,114,182,0.65)",
    swatch: "#f472b6",
  },
  {
    id: "navy",
    label: "딥 네이비",
    desc: "깊고 차분한 딥 네이비 링",
    mission: { metric: "badges", target: 3, label: "크루 뱃지 3개 이상", short: "크루 뱃지 3개", unit: "개" },
    ringBackground: "linear-gradient(135deg, #60a5fa 0%, #1e3a8a 55%, #0f172a 100%)",
    ringShadow: "0 10px 22px -12px rgba(30,58,138,0.7)",
    swatch: "#1e3a8a",
  },
  {
    id: "prism",
    label: "프리즘 실버",
    desc: "빛을 머금은 프리즘 실버 링",
    mission: { metric: "badges", target: 5, label: "크루 뱃지 5개 이상", short: "크루 뱃지 5개", unit: "개" },
    ringBackground: "linear-gradient(135deg, #f8fafc 0%, #94a3b8 40%, #e2e8f0 65%, #64748b 100%)",
    ringShadow: "0 10px 22px -12px rgba(100,116,139,0.65)",
    swatch: "#94a3b8",
  },
  {
    id: "champion",
    label: "챔피언 골드",
    desc: "활성 점수 TOP 3 크루의 골드 링",
    mission: { metric: "top3", target: 3, label: "활성 점수 TOP 3 진입", short: "TOP 3", unit: "위" },
    ringBackground: "linear-gradient(135deg, #fcd34d 0%, #fef08a 50%, #7dd3fc 100%)",
    ringShadow: "0 12px 24px -14px rgba(245,158,11,0.75)",
    swatch: "#f59e0b",
  },
];

const FRAME_MAP: Record<string, CrewEmblemFrameDef> = Object.fromEntries(
  CREW_EMBLEM_FRAMES.map((f) => [f.id, f]),
);

/** 화면 표시 전용 — 저장값이 없을 때 기존 자동 글로우(목표 달성)를 그대로 유지하는 링 스타일 */
const AUTO_GLOW_STYLES: Record<"auto-gold" | "auto-blue", { ringBackground: string; ringShadow: string }> = {
  "auto-gold": {
    ringBackground: "linear-gradient(135deg, #fcd34d 0%, #fef08a 50%, #7dd3fc 100%)",
    ringShadow: "0 12px 24px -14px rgba(245,158,11,0.75)",
  },
  "auto-blue": {
    ringBackground: "linear-gradient(135deg, #bae6fd 0%, #93c5fd 100%)",
    ringShadow: "0 12px 24px -14px rgba(37,99,235,0.65)",
  },
};

export const CREW_EMBLEM_FREE_COUNT = CREW_EMBLEM_FRAMES.filter((f) => f.mission === null).length;
export const CREW_EMBLEM_UNLOCKABLE_COUNT = CREW_EMBLEM_FRAMES.filter((f) => f.mission !== null).length;

/** 저장값·요청값 정규화 — 유효한 프리셋 id(기본 'default' 포함)면 그대로, 아니면 null(저장값 없음/자동) */
export function normalizeCrewEmblemFrameId(raw: unknown): CrewEmblemFrameId | null {
  if (typeof raw !== "string") return null;
  const id = raw.trim();
  return Object.prototype.hasOwnProperty.call(FRAME_MAP, id) ? (id as CrewEmblemFrameId) : null;
}

export function getCrewEmblemFrame(id: string | null | undefined): CrewEmblemFrameDef {
  const norm = normalizeCrewEmblemFrameId(id);
  return FRAME_MAP[norm ?? DEFAULT_CREW_EMBLEM_FRAME_ID];
}

/** 선택 가능한 프리셋의 링 스타일 (auto-gold / auto-blue 포함) */
export function getCrewEmblemStyle(id: CrewEmblemVisualId | string | null | undefined): {
  ringBackground: string;
  ringShadow: string;
} {
  if (id === "auto-gold" || id === "auto-blue") return AUTO_GLOW_STYLES[id];
  const frame = getCrewEmblemFrame(id);
  return { ringBackground: frame.ringBackground, ringShadow: frame.ringShadow };
}

function num(v: number | null | undefined): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function fmtKm(v: number): string {
  return round1(v).toLocaleString("ko-KR", { maximumFractionDigits: 1 });
}

export type CrewEmblemFrameProgress = {
  unlocked: boolean;
  /** 해금 조건 한 줄 (예: "크루원 10명 이상") */
  condition: string;
  /** 진행률 0~100 */
  pct: number;
  /** "현재 4명 / 10명 · 6명 남음" 같은 한 줄 안내 */
  progressText: string;
  currentText: string;
  targetText: string;
  remainText: string;
  /** 조건 달성까지 남은 수치 (0이면 달성) */
  remaining: number;
};

/** 프리셋 해금 여부 + 현재 진행률·남은 수치 */
export function crewEmblemFrameProgress(
  frame: CrewEmblemFrameDef,
  stats: CrewEmblemStats,
): CrewEmblemFrameProgress {
  const mission = frame.mission;
  if (!mission) {
    return {
      unlocked: true,
      condition: "기본 제공",
      pct: 100,
      progressText: "항상 사용할 수 있어요",
      currentText: "",
      targetText: "",
      remainText: "",
      remaining: 0,
    };
  }
  const unlockAll = stats.unlockAll === true;
  const clampPct = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

  switch (mission.metric) {
    case "members": {
      const current = num(stats.memberCount);
      const target = mission.target;
      const remain = Math.max(0, target - current);
      const unlocked = unlockAll || current >= target;
      return {
        unlocked,
        condition: mission.label,
        pct: unlocked ? 100 : clampPct((current / target) * 100),
        progressText: unlocked
          ? `현재 ${current}명 · 조건 달성`
          : `현재 ${current} / ${target}명 · ${remain}명 남음`,
        currentText: `${current}명`,
        targetText: `${target}명`,
        remainText: `${remain}명 남음`,
        remaining: remain,
      };
    }
    case "totalKm": {
      const current = round1(num(stats.totalKm));
      const target = mission.target;
      const remain = round1(Math.max(0, target - current));
      const unlocked = unlockAll || current >= target;
      return {
        unlocked,
        condition: mission.label,
        pct: unlocked ? 100 : clampPct((current / target) * 100),
        progressText: unlocked
          ? `현재 ${fmtKm(current)}km · 조건 달성`
          : `현재 ${fmtKm(current)} / ${target.toLocaleString("ko-KR")}km · ${fmtKm(remain)}km 남음`,
        currentText: `${fmtKm(current)}km`,
        targetText: `${target.toLocaleString("ko-KR")}km`,
        remainText: `${fmtKm(remain)}km 남음`,
        remaining: remain,
      };
    }
    case "regularRuns": {
      const current = num(stats.regularRunCount);
      const target = mission.target;
      const remain = Math.max(0, target - current);
      const unlocked = unlockAll || current >= target;
      return {
        unlocked,
        condition: mission.label,
        pct: unlocked ? 100 : clampPct((current / target) * 100),
        progressText: unlocked
          ? `현재 정기런 ${current}회 개최 · 조건 달성`
          : `현재 정기런 ${current} / ${target}회 · ${remain}회 더 개최하면 해금`,
        currentText: `${current}회`,
        targetText: `${target}회`,
        remainText: `${remain}회 남음`,
        remaining: remain,
      };
    }
    case "badges": {
      const current = num(stats.earnedBadges);
      const target = mission.target;
      const remain = Math.max(0, target - current);
      const unlocked = unlockAll || current >= target;
      return {
        unlocked,
        condition: mission.label,
        pct: unlocked ? 100 : clampPct((current / target) * 100),
        progressText: unlocked
          ? `현재 크루 뱃지 ${current}개 · 조건 달성`
          : `현재 크루 뱃지 ${current} / ${target}개 · ${remain}개 남음`,
        currentText: `${current}개`,
        targetText: `${target}개`,
        remainText: `${remain}개 남음`,
        remaining: remain,
      };
    }
    case "top3":
    default: {
      const total = Math.max(0, num(stats.totalCrews));
      const rank = stats.scoreRank != null && Number(stats.scoreRank) > 0 ? Number(stats.scoreRank) : null;
      const current = rank ?? (total > 0 ? total + 1 : 4);
      const target = mission.target;
      const remain = Math.max(0, current - target);
      const unlocked = unlockAll || (rank !== null && rank <= target);
      return {
        unlocked,
        condition: mission.label,
        pct: unlocked ? 100 : clampPct((target / current) * 100),
        progressText: unlocked
          ? `현재 ${rank}위${total > 0 ? ` / 전체 ${total}개 크루` : ""} · 조건 달성`
          : total > 0 && rank !== null
            ? `현재 ${current}위 / 전체 ${total}개 크루 · TOP ${target}까지 ${remain}계단`
            : `현재 순위권 밖 · TOP ${target} 진입 시 해금`,
        currentText: rank !== null ? `${current}위` : "순위 밖",
        targetText: `TOP ${target}`,
        remainText: remain > 0 ? `${remain}계단 남음` : "달성",
        remaining: remain,
      };
    }
  }
}

export function isCrewEmblemFrameUnlocked(id: string | null | undefined, stats: CrewEmblemStats): boolean {
  const frame = getCrewEmblemFrame(id);
  return crewEmblemFrameProgress(frame, stats).unlocked;
}

export type CrewEmblemDisplaySource = "selected" | "auto-highlight" | "auto-glow" | "default";

/**
 * 실제 화면에 그릴 링 결정
 *  1) 저장값이 있으면 → 잠금 여부와 무관하게 'default' 는 명시 선택(자동 강조 해제), 그 외는 해금 시 그 프리셋
 *  2) 저장값이 없거나(자동) 저장값이 잠겨 있으면(업적 하락) → 기존 자동 표시 유지
 *       활성 점수 TOP 3 → champion(골드) / 목표 달성 글로우 → auto-gold·auto-blue / 그 외 → default(화이트)
 */
export function resolveCrewEmblemDisplay(input: {
  stored: string | null | undefined;
  stats: CrewEmblemStats;
  /** 활성 점수 TOP 3 (자동 골드 강조) */
  highlighted?: boolean;
  /** 크루 목표 달성 글로우 (crewAchievementGlow 결과) */
  glow?: "blue" | "gold" | null;
}): { visualId: CrewEmblemVisualId; source: CrewEmblemDisplaySource } {
  const storedId = normalizeCrewEmblemFrameId(input.stored);
  if (storedId === "default") return { visualId: "default", source: "selected" };
  if (storedId) {
    if (isCrewEmblemFrameUnlocked(storedId, input.stats)) return { visualId: storedId, source: "selected" };
  }
  if (input.highlighted) return { visualId: "champion", source: "auto-highlight" };
  if (input.glow) return { visualId: input.glow === "gold" ? "auto-gold" : "auto-blue", source: "auto-glow" };
  return { visualId: "default", source: "default" };
}
