/**
 * 크루원(CrewOne) MY CREW 카드 꾸미기 — 크루 뱃지 해금형 옵션 정의 (클라이언트·서버 공용 순수 로직)
 *
 *  · MY CARD 꾸미기(lib/card-custom.ts)와 같은 결의 심플한 포인트 요소 3가지
 *      - 포인트 색상 · 상단 바 (topColor) : 크루 대표색(기본) · 로열 블루 · 에메랄드 · 선셋 코랄 · 챔피언 골드 · 오로라
 *      - 테두리 · 글로우 (glow)          : 기본 · 블루 글로우 · 골드 글로우 · 오로라 글로우
 *      - 대표 크루 뱃지 (badgeIds)        : 획득한 크루 뱃지(31종) 중 최대 3개
 *  · 해금 단계는 크루가 획득한 단체 뱃지 수(earnedBadges) 기준
 *      tier 0 : 누구나
 *      tier 1 : 크루 뱃지 3개
 *      tier 2 : 크루 뱃지 6개
 *      tier 3 : 크루 뱃지 10개
 *  · 저장은 crews.card_customization JSONB — 잠긴 선택은 resolve 단계에서 기본값으로 되돌린다.
 */

import { DEFAULT_CREW_DDAY_SETTING, parseCrewDdaySetting, type CrewDdaySetting } from "@/lib/crew-events";
import {
  crewMileageThemeProgress,
  DEFAULT_CREW_MILEAGE_THEME_ID,
  getCrewMileageTheme,
  isCrewMileageThemeUnlocked,
  normalizeCrewMileageThemeId,
  resolveCrewMileageThemeId,
  type CrewMileageMissionStats,
} from "@/lib/crew-mileage-themes";

export type CrewCardTier = 0 | 1 | 2 | 3;

export type CrewCardUnlockStats = {
  /** 크루가 획득한 단체 뱃지 수 (CrewBadgeResult.earned) */
  earnedBadges: number;
  /** 운영자(총관리자)가 부여한 꾸미기 전체 해금(테스터 혜택) — 모든 티어 잠금 해제 */
  unlockAll?: boolean;
  /** 크루 미션 해금(마일리지 창 색상)용 — 승인 크루원 수 (없으면 0으로 간주) */
  memberCount?: number;
  /** 크루 미션 해금용 — 정기런 누적 출석 인정 횟수 */
  attendanceCount?: number;
  /** 크루 미션 해금용 — 크루 누적 인정 마일리지(km) */
  totalKm?: number;
};

/** CrewCardUnlockStats → 마일리지 창 색상 미션 통계 */
export function crewCardMileageMissionStats(stats: CrewCardUnlockStats): CrewMileageMissionStats {
  return {
    memberCount: stats.memberCount ?? 0,
    attendanceCount: stats.attendanceCount ?? 0,
    totalKm: stats.totalKm ?? 0,
    earnedBadges: stats.earnedBadges,
    ...(stats.unlockAll ? { unlockAll: true } : {}),
  };
}

export type CrewCardTopColorOption = {
  id: string;
  label: string;
  tier: CrewCardTier;
};

export const CREW_CARD_TOP_COLORS: readonly CrewCardTopColorOption[] = [
  { id: "crew", label: "크루 대표색", tier: 0 },
  { id: "blue", label: "로열 블루", tier: 0 },
  { id: "emerald", label: "에메랄드", tier: 1 },
  { id: "coral", label: "선셋 코랄", tier: 1 },
  { id: "gold", label: "챔피언 골드", tier: 2 },
  { id: "aurora", label: "오로라", tier: 3 },
];

export type CrewCardGlowOption = {
  id: string;
  label: string;
  tier: CrewCardTier;
  desc: string;
};

export const CREW_CARD_GLOWS: readonly CrewCardGlowOption[] = [
  { id: "none", label: "기본", tier: 0, desc: "차분한 기본 테두리" },
  { id: "blue", label: "블루 글로우", tier: 1, desc: "시원한 블루 빛" },
  { id: "gold", label: "골드 글로우", tier: 2, desc: "챔피언 골드 빛" },
  { id: "aurora", label: "오로라 글로우", tier: 3, desc: "오로라빛 테두리" },
];

/** MY CREW 카드 표시 항목 — 켜고 끄면 카드에서 해당 영역이 숨겨진다(기본 전부 표시) */
export const CREW_CARD_DISPLAY_ITEMS = [
  { id: "regionRank", label: "지역 순위" },
  { id: "attendance", label: "이달 출석" },
  { id: "badgeCount", label: "크루 뱃지 수" },
  { id: "badges", label: "메탈릭 뱃지" },
  { id: "gauge", label: "마일리지 게이지" },
  { id: "members", label: "크루원 수" },
  { id: "sub3", label: "Sub-3 배지" },
  { id: "active", label: "활성 지표" },
  // 광장 상세 모달 · 크루 소개 카드에서 빼고 넣을 수 있는 항목
  { id: "region", label: "지역" },
  { id: "place", label: "활동 장소" },
  { id: "about", label: "소개글" },
  { id: "regularRun", label: "정기런 안내" },
  { id: "season", label: "시즌 기록" },
] as const;

export type CrewCardDisplayItemId = (typeof CREW_CARD_DISPLAY_ITEMS)[number]["id"];
const CREW_CARD_DISPLAY_IDS: readonly string[] = CREW_CARD_DISPLAY_ITEMS.map((i) => i.id);

/** 크루원 정보 공개 범위 — 카드·광장 상세 모달·공개 API 응답에 반영 */
export const CREW_MEMBER_VISIBILITIES = [
  { id: "full", label: "전체 공개", desc: "아바타 + 이름 · 크루원 수" },
  { id: "avatars", label: "아바타만", desc: "아바타 · 인원수만 (이름 숨김)" },
  { id: "count", label: "인원수만", desc: "크루원 수 숫자만" },
  { id: "hidden", label: "비공개", desc: "크루원 정보 숨김" },
] as const;

export type CrewMemberVisibility = (typeof CREW_MEMBER_VISIBILITIES)[number]["id"];
const CREW_MEMBER_VISIBILITY_IDS: readonly string[] = CREW_MEMBER_VISIBILITIES.map((v) => v.id);

export function parseCrewMemberVisibility(raw: unknown): CrewMemberVisibility {
  return typeof raw === "string" && CREW_MEMBER_VISIBILITY_IDS.includes(raw)
    ? (raw as CrewMemberVisibility)
    : "full";
}

export function crewMemberVisibilityLabel(id: string | null | undefined): string {
  return CREW_MEMBER_VISIBILITIES.find((v) => v.id === id)?.label ?? "전체 공개";
}

export type CrewCardCustomization = {
  topColor: string;
  glow: string;
  /** 마일리지 창 색상 테마 id (lib/crew-mileage-themes.ts — 기본 white, 크루 미션 해금 7종) */
  mileageTheme: string;
  /** 대표 크루 뱃지 최대 3개 (획득한 크루 뱃지 id) */
  badgeIds: string[];
  /** 숨긴 표시 항목 id 목록 (CREW_CARD_DISPLAY_ITEMS 중 끈 것) */
  hidden: string[];
  /** 크루원 정보 공개 범위 (기본 full) */
  memberVisibility: CrewMemberVisibility;
  /** 운영자 전용 — 꾸미기 전체 해금(테스터 혜택). true 면 모든 포인트 색상·글로우 티어가 열린다 */
  adminUnlockAll?: boolean;
  /** 운영자 메모(선택) — 일반 화면에는 노출하지 않는다 */
  unlockNote?: string;
  /** 크루 카드 D-Day 배지 설정 — { enabled, sourceType: 'auto'|'event'|'race', eventId?, raceId?, label?, targetDate? } */
  ddaySetting: CrewDdaySetting;
};

export const CREW_CARD_MAX_PICKED_BADGES = 3;

/** 공용 MY CREW 카드(/home · 크루방 · 광장 상세 모달 · LIVE 미리보기) 공통 최소 높이 —
 *  항목을 꺼도 빈 공간만큼 카드가 줄지 않도록 모든 MY CREW 카드에 같은 최소 높이를 준다 */
export const CREW_CARD_MIN_HEIGHT_CLASS = "min-h-[520px] sm:min-h-[532px]";

export const DEFAULT_CREW_CARD_CUSTOMIZATION: CrewCardCustomization = {
  topColor: "crew",
  glow: "none",
  mileageTheme: DEFAULT_CREW_MILEAGE_THEME_ID,
  badgeIds: [],
  hidden: [],
  memberVisibility: "full",
  ddaySetting: DEFAULT_CREW_DDAY_SETTING,
};

export function isCrewCardTierUnlocked(tier: CrewCardTier, stats: CrewCardUnlockStats): boolean {
  if (tier <= 0 || stats.unlockAll) return true;
  if (tier === 1) return stats.earnedBadges >= 3;
  if (tier === 2) return stats.earnedBadges >= 6;
  return stats.earnedBadges >= 10;
}

/** 잠긴 옵션에 표시할 1줄 조건 */
export function crewCardTierLockLabel(tier: CrewCardTier): string {
  if (tier === 1) return "크루 뱃지 3개 달성 시 해금";
  if (tier === 2) return "크루 뱃지 6개 달성 시 해금";
  if (tier === 3) return "크루 뱃지 10개 달성 시 해금";
  return "";
}

export type CrewCardTierProgress = {
  tier: CrewCardTier;
  condition: string;
  progressText: string;
  pct: number;
};

/** 잠긴 MY CREW 꾸미기 티어의 해금 조건 + 현재 진행률 (탭 시 안내 박스용) */
export function crewCardTierProgress(tier: CrewCardTier, stats: CrewCardUnlockStats): CrewCardTierProgress {
  const condition = tier > 0 ? crewCardTierLockLabel(tier) : "기본 제공";
  if (tier <= 0) return { tier, condition, progressText: "항상 사용할 수 있어요", pct: 100 };
  const target = tier === 1 ? 3 : tier === 2 ? 6 : 10;
  const badges = Number.isFinite(stats.earnedBadges) && stats.earnedBadges > 0 ? Math.floor(stats.earnedBadges) : 0;
  const unlocked = stats.unlockAll === true || badges >= target;
  const remain = Math.max(0, target - badges);
  return {
    tier,
    condition,
    pct: unlocked ? 100 : Math.max(0, Math.min(100, Math.round((badges / target) * 100))),
    progressText: unlocked
      ? `현재 크루 뱃지 ${badges}개 · 조건 달성`
      : `현재 크루 뱃지 ${badges} / ${target}개 · ${remain}개 남음`,
  };
}

export function getCrewTopColor(id: string | null | undefined): CrewCardTopColorOption {
  return CREW_CARD_TOP_COLORS.find((o) => o.id === id) ?? CREW_CARD_TOP_COLORS[0];
}

export function getCrewGlow(id: string | null | undefined): CrewCardGlowOption {
  return CREW_CARD_GLOWS.find((o) => o.id === id) ?? CREW_CARD_GLOWS[0];
}

/** 잠긴 마일리지 테마 안내 문구 (서버 403 메시지·UI 공용) */
export function crewMileageThemeLockLabel(id: string | null | undefined, stats: CrewCardUnlockStats): string {
  const theme = getCrewMileageTheme(id);
  if (isCrewMileageThemeUnlocked(theme, crewCardMileageMissionStats(stats))) return "";
  const p = crewMileageThemeProgress(theme, crewCardMileageMissionStats(stats));
  return `${theme.label} — ${p.label} (현재 ${p.currentText} / ${p.targetText}${p.unit})`;
}

/** 카드 상단 1.5px 포인트 바 그라데이션 — "crew" 는 크루 대표색 → 블루 */
export function crewCardTopBarBackground(id: string | null | undefined, crewColor: string): string {
  switch (getCrewTopColor(id).id) {
    case "blue":
      return "linear-gradient(90deg, #2563eb, #38bdf8)";
    case "emerald":
      return "linear-gradient(90deg, #047857, #34d399)";
    case "coral":
      return "linear-gradient(90deg, #e11d48, #fb923c)";
    case "gold":
      return "linear-gradient(90deg, #b45309, #fbbf24)";
    case "aurora":
      return "linear-gradient(90deg, #22d3ee, #a78bfa, #f472b6, #facc15)";
    default:
      return `linear-gradient(90deg, ${crewColor}, #3b82f6)`;
  }
}

/** 글로우 CSS 클래스 (globals.css 의 .crew-card-glow--* ) — "none" 이면 null */
export function crewCardGlowClass(id: string | null | undefined): string | null {
  const glow = getCrewGlow(id);
  if (glow.id === "none") return null;
  return `crew-card-glow crew-card-glow--${glow.id}`;
}

/** DB의 JSONB 값(또는 요청 본문)을 안전하게 정규화 */
export function parseCrewCardCustomization(raw: unknown): CrewCardCustomization {
  let value: unknown = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      value = null;
    }
  }
  const rec = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const topColor = typeof rec.topColor === "string" ? getCrewTopColor(rec.topColor).id : DEFAULT_CREW_CARD_CUSTOMIZATION.topColor;
  const glow = typeof rec.glow === "string" ? getCrewGlow(rec.glow).id : DEFAULT_CREW_CARD_CUSTOMIZATION.glow;
  const mileageTheme = normalizeCrewMileageThemeId(rec.mileageTheme);
  const rawIds = Array.isArray(rec.badgeIds) ? rec.badgeIds : [];
  const badgeIds: string[] = [];
  for (const item of rawIds) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (!id || badgeIds.includes(id)) continue;
    badgeIds.push(id);
    if (badgeIds.length >= CREW_CARD_MAX_PICKED_BADGES) break;
  }
  const rawHidden = Array.isArray(rec.hidden) ? rec.hidden : [];
  const hidden: string[] = [];
  for (const item of rawHidden) {
    if (typeof item !== "string") continue;
    const id = item.trim();
    if (!CREW_CARD_DISPLAY_IDS.includes(id) || hidden.includes(id)) continue;
    hidden.push(id);
  }
  const memberVisibility = parseCrewMemberVisibility(rec.memberVisibility);
  const adminUnlockAll = rec.adminUnlockAll === true;
  const rawNote = typeof rec.unlockNote === "string" ? rec.unlockNote.trim().slice(0, 80) : "";
  const ddaySetting = parseCrewDdaySetting(rec.ddaySetting);
  return {
    topColor,
    glow,
    mileageTheme,
    badgeIds,
    hidden,
    memberVisibility,
    ddaySetting,
    ...(adminUnlockAll ? { adminUnlockAll: true } : {}),
    ...(rawNote ? { unlockNote: rawNote } : {}),
  };
}

/** 해금하지 못한 선택은 기본값으로 되돌려 실제 표시용 설정을 계산한다 */
export function resolveCrewCardCustomization(
  custom: CrewCardCustomization,
  stats: CrewCardUnlockStats,
): CrewCardCustomization {
  const effectiveStats: CrewCardUnlockStats = custom.adminUnlockAll ? { ...stats, unlockAll: true } : stats;
  const top = getCrewTopColor(custom.topColor);
  const glow = getCrewGlow(custom.glow);
  return {
    topColor: isCrewCardTierUnlocked(top.tier, effectiveStats) ? top.id : DEFAULT_CREW_CARD_CUSTOMIZATION.topColor,
    glow: isCrewCardTierUnlocked(glow.tier, effectiveStats) ? glow.id : DEFAULT_CREW_CARD_CUSTOMIZATION.glow,
    // 마일리지 창 색상 — 크루 미션 미달성 시 기본값(클린 화이트)으로 되돌린다
    mileageTheme: resolveCrewMileageThemeId(custom.mileageTheme, crewCardMileageMissionStats(effectiveStats)),
    badgeIds: custom.badgeIds.slice(0, CREW_CARD_MAX_PICKED_BADGES),
    hidden: Array.isArray(custom.hidden) ? custom.hidden.filter((id) => CREW_CARD_DISPLAY_IDS.includes(id)) : [],
    memberVisibility: parseCrewMemberVisibility(custom.memberVisibility),
    ddaySetting: parseCrewDdaySetting(custom.ddaySetting),
    ...(custom.adminUnlockAll ? { adminUnlockAll: true } : {}),
    ...(custom.unlockNote ? { unlockNote: custom.unlockNote } : {}),
  };
}
