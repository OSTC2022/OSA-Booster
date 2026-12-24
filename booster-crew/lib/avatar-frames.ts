/**
 * 크루원(CrewOne) 개인 원형 프로필 테두리 — 개인 업적 해금형 프리셋 12종 (클라이언트·서버 공용 순수 로직)
 *
 *  · 기본(항상 무료) 2종
 *      default  (클래식 화이트) — 기존 기본 화이트 링
 *      crewone  (크루원 블루)   — 크루원 로열 블루 그라데이션
 *  · 업적 해금 10종 — 전부 실제 DB 지표로 100% 자동 판정 (수동 조작 없음)
 *      mint     (민트 에메랄드)  — 개인 뱃지 1개 이상
 *      sky      (스카이 블루)    — 개인 뱃지 5개 이상
 *      coral    (코랄 오렌지)    — 이번 달 30km 이상
 *      rose     (로즈 핑크)      — 정기런 출석 인정 1회 이상
 *      gold     (선셋 골드)      — 이번 달 100km 이상
 *      navy     (딥 네이비)      — 누적 100km 이상
 *      royal    (로열 퍼플)      — 누적 300km 이상
 *      prism    (프리즘 실버)    — 누적 500km 이상
 *      aurora   (오로라)         — Sub-3 풀코스 또는 뱃지 25개 이상
 *      champion (챔피언 골드)    — Sub-3 풀코스(3시간 이내) 기록 보유
 *  · 저장은 crew_members.card_customization JSONB 의 avatarFrame 필드 — 스키마 변경 0건.
 *    (기존 값에 avatarFrame 이 없으면 default = 깔끔한 기본 링 유지)
 *  · 잠긴 프리셋은 미리보기만 가능하고 저장은 서버(/api/me/card-style)가 재검증해 403 으로 차단한다.
 *  · 운영자 꾸미기 전체 해금(card_customization.adminUnlockAll === true)이면 12종 모두 열린다.
 */

import type { CardUnlockStats } from "@/lib/card-custom";

export type AvatarFrameId =
  | "default"
  | "crewone"
  | "mint"
  | "sky"
  | "coral"
  | "rose"
  | "gold"
  | "navy"
  | "royal"
  | "prism"
  | "aurora"
  | "champion";

export type AvatarFrameMetric = "badges" | "monthKm" | "totalKm" | "attendance" | "sub3OrBadges" | "sub3";

export type AvatarFrameMission = {
  metric: AvatarFrameMetric;
  target: number;
  /** 해금 조건 한 줄 (예: "이번 달 30km 이상") */
  label: string;
  /** 칩·카드용 짧은 표기 (예: "이번 달 30km") */
  short: string;
  unit: string;
};

export type AvatarFrameDef = {
  id: AvatarFrameId;
  label: string;
  desc: string;
  /** null 이면 항상 무료(기본 열림) */
  mission: AvatarFrameMission | null;
  /** 원형 링(바깥 띠) CSS background */
  ringBackground: string;
  /** 원형 링 CSS box-shadow (테두리 하이라이트 + 은은한 그림자) */
  ringShadow: string;
  /** 미리보기 스와치용 대표 색 */
  swatch: string;
};

export type AvatarFrameStats = CardUnlockStats;

export const DEFAULT_AVATAR_FRAME_ID: AvatarFrameId = "default";

export const AVATAR_FRAMES: readonly AvatarFrameDef[] = [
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
    mission: { metric: "badges", target: 1, label: "개인 뱃지 1개 이상", short: "뱃지 1개", unit: "개" },
    ringBackground: "linear-gradient(135deg, #6ee7b7 0%, #10b981 55%, #0f766e 100%)",
    ringShadow: "0 10px 22px -12px rgba(16,185,129,0.65)",
    swatch: "#10b981",
  },
  {
    id: "sky",
    label: "스카이 블루",
    desc: "맑은 하늘빛 스카이 링",
    mission: { metric: "badges", target: 5, label: "개인 뱃지 5개 이상", short: "뱃지 5개", unit: "개" },
    ringBackground: "linear-gradient(135deg, #7dd3fc 0%, #38bdf8 50%, #2563eb 100%)",
    ringShadow: "0 10px 22px -12px rgba(14,165,233,0.65)",
    swatch: "#38bdf8",
  },
  {
    id: "coral",
    label: "코랄 오렌지",
    desc: "따뜻한 코랄-오렌지 링",
    mission: { metric: "monthKm", target: 30, label: "이번 달 30km 이상", short: "이번 달 30km", unit: "km" },
    ringBackground: "linear-gradient(135deg, #fdba74 0%, #fb923c 55%, #f43f5e 100%)",
    ringShadow: "0 10px 22px -12px rgba(251,146,60,0.65)",
    swatch: "#fb923c",
  },
  {
    id: "rose",
    label: "로즈 핑크",
    desc: "생기 있는 로즈-핑크 링",
    mission: { metric: "attendance", target: 1, label: "정기런 출석 1회 이상", short: "정기런 1회", unit: "회" },
    ringBackground: "linear-gradient(135deg, #fbcfe8 0%, #f472b6 55%, #be185d 100%)",
    ringShadow: "0 10px 22px -12px rgba(244,114,182,0.65)",
    swatch: "#f472b6",
  },
  {
    id: "gold",
    label: "선셋 골드",
    desc: "노을빛 선셋 골드 링",
    mission: { metric: "monthKm", target: 100, label: "이번 달 100km 이상", short: "이번 달 100km", unit: "km" },
    ringBackground: "linear-gradient(135deg, #fef08a 0%, #fbbf24 55%, #d97706 100%)",
    ringShadow: "0 10px 22px -12px rgba(245,158,11,0.65)",
    swatch: "#fbbf24",
  },
  {
    id: "navy",
    label: "딥 네이비",
    desc: "깊고 차분한 딥 네이비 링",
    mission: { metric: "totalKm", target: 100, label: "누적 100km 이상", short: "누적 100km", unit: "km" },
    ringBackground: "linear-gradient(135deg, #60a5fa 0%, #1e3a8a 55%, #0f172a 100%)",
    ringShadow: "0 10px 22px -12px rgba(30,58,138,0.7)",
    swatch: "#1e3a8a",
  },
  {
    id: "royal",
    label: "로열 퍼플",
    desc: "깊이 있는 로열 퍼플 링",
    mission: { metric: "totalKm", target: 300, label: "누적 300km 이상", short: "누적 300km", unit: "km" },
    ringBackground: "linear-gradient(135deg, #c4b5fd 0%, #8b5cf6 55%, #5b21b6 100%)",
    ringShadow: "0 10px 22px -12px rgba(139,92,246,0.65)",
    swatch: "#8b5cf6",
  },
  {
    id: "prism",
    label: "프리즘 실버",
    desc: "빛을 머금은 프리즘 실버 링",
    mission: { metric: "totalKm", target: 500, label: "누적 500km 이상", short: "누적 500km", unit: "km" },
    ringBackground: "linear-gradient(135deg, #f8fafc 0%, #94a3b8 40%, #e2e8f0 65%, #64748b 100%)",
    ringShadow: "0 10px 22px -12px rgba(100,116,139,0.65)",
    swatch: "#94a3b8",
  },
  {
    id: "aurora",
    label: "오로라",
    desc: "여섯 빛깔 오로라 그라데이션 링",
    mission: {
      metric: "sub3OrBadges",
      target: 25,
      label: "Sub-3 풀코스 또는 뱃지 25개 이상",
      short: "Sub-3 · 뱃지 25개",
      unit: "개",
    },
    ringBackground: "conic-gradient(from 210deg, #22d3ee, #a78bfa, #f472b6, #facc15, #34d399, #22d3ee)",
    ringShadow: "0 10px 24px -12px rgba(167,139,250,0.7)",
    swatch: "#a78bfa",
  },
  {
    id: "champion",
    label: "챔피언 골드",
    desc: "Sub-3 풀코스 러너의 골드 링",
    mission: { metric: "sub3", target: 1, label: "Sub-3 풀코스(3시간 이내) 기록", short: "Sub-3 풀코스", unit: "회" },
    ringBackground: "linear-gradient(135deg, #fcd34d 0%, #fef08a 50%, #f59e0b 100%)",
    ringShadow: "0 12px 24px -14px rgba(245,158,11,0.75)",
    swatch: "#f59e0b",
  },
];

const FRAME_MAP: Record<string, AvatarFrameDef> = Object.fromEntries(AVATAR_FRAMES.map((f) => [f.id, f]));

export const AVATAR_FRAME_FREE_COUNT = AVATAR_FRAMES.filter((f) => f.mission === null).length;
export const AVATAR_FRAME_UNLOCKABLE_COUNT = AVATAR_FRAMES.filter((f) => f.mission !== null).length;

/** 저장값·요청값 정규화 — 유효한 프리셋 id 면 그대로, 아니면 기본(default) */
export function normalizeAvatarFrameId(raw: unknown): AvatarFrameId {
  if (typeof raw !== "string") return DEFAULT_AVATAR_FRAME_ID;
  const id = raw.trim();
  return Object.prototype.hasOwnProperty.call(FRAME_MAP, id) ? (id as AvatarFrameId) : DEFAULT_AVATAR_FRAME_ID;
}

export function getAvatarFrame(id: string | null | undefined): AvatarFrameDef {
  return FRAME_MAP[normalizeAvatarFrameId(id)] ?? FRAME_MAP[DEFAULT_AVATAR_FRAME_ID];
}

/** 프리셋 링 스타일 */
export function getAvatarFrameStyle(id: string | null | undefined): {
  ringBackground: string;
  ringShadow: string;
} {
  const frame = getAvatarFrame(id);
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

export type AvatarFrameProgress = {
  unlocked: boolean;
  /** 해금 조건 한 줄 */
  condition: string;
  /** 진행률 0~100 */
  pct: number;
  /** "현재 뱃지 1 / 5개 · 4개 남음" 같은 한 줄 안내 */
  progressText: string;
  currentText: string;
  targetText: string;
  remainText: string;
  /** 조건 달성까지 남은 수치 (0이면 달성) */
  remaining: number;
};

/** 프리셋 해금 여부 + 현재 진행률·남은 수치 */
export function avatarFrameProgress(
  frame: AvatarFrameDef,
  stats: AvatarFrameStats,
): AvatarFrameProgress {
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
          ? `현재 뱃지 ${current}개 · 조건 달성`
          : `현재 뱃지 ${current} / ${target}개 · ${remain}개 남음`,
        currentText: `${current}개`,
        targetText: `${target}개`,
        remainText: `${remain}개 남음`,
        remaining: remain,
      };
    }
    case "monthKm": {
      const current = round1(num(stats.monthKm));
      const target = mission.target;
      const remain = round1(Math.max(0, target - current));
      const unlocked = unlockAll || current >= target;
      return {
        unlocked,
        condition: mission.label,
        pct: unlocked ? 100 : clampPct((current / target) * 100),
        progressText: unlocked
          ? `현재 이번 달 ${fmtKm(current)}km · 조건 달성`
          : `현재 이번 달 ${fmtKm(current)} / ${target}km · ${fmtKm(remain)}km 남음`,
        currentText: `${fmtKm(current)}km`,
        targetText: `${target}km`,
        remainText: `${fmtKm(remain)}km 남음`,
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
          ? `현재 누적 ${fmtKm(current)}km · 조건 달성`
          : `현재 누적 ${fmtKm(current)} / ${target.toLocaleString("ko-KR")}km · ${fmtKm(remain)}km 남음`,
        currentText: `${fmtKm(current)}km`,
        targetText: `${target.toLocaleString("ko-KR")}km`,
        remainText: `${fmtKm(remain)}km 남음`,
        remaining: remain,
      };
    }
    case "attendance": {
      const current = num(stats.attendanceCount);
      const target = mission.target;
      const remain = Math.max(0, target - current);
      const unlocked = unlockAll || current >= target;
      return {
        unlocked,
        condition: mission.label,
        pct: unlocked ? 100 : clampPct((current / target) * 100),
        progressText: unlocked
          ? `현재 정기런 출석 ${current}회 · 조건 달성`
          : `현재 정기런 출석 ${current} / ${target}회 · ${remain}회 남음`,
        currentText: `${current}회`,
        targetText: `${target}회`,
        remainText: `${remain}회 남음`,
        remaining: remain,
      };
    }
    case "sub3OrBadges": {
      const badges = num(stats.earnedBadges);
      const target = mission.target;
      const remain = Math.max(0, target - badges);
      const unlocked = unlockAll || stats.hasSub3 || badges >= target;
      return {
        unlocked,
        condition: mission.label,
        pct: unlocked ? 100 : clampPct((badges / target) * 100),
        progressText: unlocked
          ? stats.hasSub3
            ? "Sub-3 풀코스 기록 보유 · 조건 달성"
            : `현재 뱃지 ${badges}개 · 조건 달성`
          : `Sub-3 풀코스 달성 또는 뱃지 ${badges} / ${target}개 · ${remain}개 남음`,
        currentText: stats.hasSub3 ? "Sub-3" : `${badges}개`,
        targetText: `Sub-3 또는 ${target}개`,
        remainText: `${remain}개 남음`,
        remaining: remain,
      };
    }
    case "sub3":
    default: {
      const unlocked = unlockAll || stats.hasSub3;
      return {
        unlocked,
        condition: mission.label,
        pct: unlocked ? 100 : 0,
        progressText: unlocked
          ? "Sub-3 풀코스 기록 보유 · 조건 달성"
          : "Sub-3 풀코스(3시간 이내) 기록 미보유",
        currentText: stats.hasSub3 ? "Sub-3" : "미보유",
        targetText: "Sub-3",
        remainText: "Sub-3 기록 필요",
        remaining: unlocked ? 0 : 1,
      };
    }
  }
}

export function isAvatarFrameUnlocked(id: string | null | undefined, stats: AvatarFrameStats): boolean {
  const frame = getAvatarFrame(id);
  return avatarFrameProgress(frame, stats).unlocked;
}
