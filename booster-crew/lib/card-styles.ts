/** 크루 지역 · 구독 전용 크루 소개 카드 꾸미기 스타일 정의 */

import { PROVINCE_NAMES, normalizeProvince } from "@/lib/regions";

/** 활동 지역 1단계 — 17개 시/도 전체 이름 */
export const CREW_REGIONS = PROVINCE_NAMES;
export type CrewRegion = string;
export const REGION_FILTERS = ["전체", ...CREW_REGIONS];
export type RegionFilter = string;

export function normalizeRegion(value: unknown): CrewRegion {
  return normalizeProvince(value);
}

export const CARD_BORDER_STYLES = [
  { id: "default", label: "기본", desc: "차분한 기본 테두리" },
  { id: "gradient", label: "그라데이션", desc: "크루허브 오렌지 그라데이션 프레임" },
  { id: "neon", label: "네온", desc: "시안빛 네온 글로우" },
  { id: "gold", label: "골드", desc: "챔피언 골드 프레임" },
] as const;
export type CardBorderStyle = (typeof CARD_BORDER_STYLES)[number]["id"];

export const CARD_FONT_STYLES = [
  { id: "sans", label: "기본", sample: "크루허브", desc: "깔끔한 고딕" },
  { id: "sport", label: "스포티", sample: "RUN FAST", desc: "기울어진 임팩트 체" },
  { id: "serif", label: "클래식", sample: "러닝 클럽", desc: "명조 세리프" },
  { id: "mono", label: "기록형", sample: "05:30 PACE", desc: "고정폭 모노" },
] as const;
export type CardFontStyle = (typeof CARD_FONT_STYLES)[number]["id"];

export function normalizeBorderStyle(value: unknown): CardBorderStyle {
  const v = String(value ?? "").trim();
  return (CARD_BORDER_STYLES as readonly { id: string }[]).some((s) => s.id === v)
    ? (v as CardBorderStyle)
    : "default";
}

export function normalizeFontStyle(value: unknown): CardFontStyle {
  const v = String(value ?? "").trim();
  return (CARD_FONT_STYLES as readonly { id: string }[]).some((s) => s.id === v)
    ? (v as CardFontStyle)
    : "sans";
}

/** 카드 테두리 테마 CSS 클래스 (globals.css 의 .crew-card--* ) */
export function cardBorderClass(style: string | null | undefined): string {
  return `crew-card--${normalizeBorderStyle(style)}`;
}

/** 카드 글씨체 스타일 CSS 클래스 (globals.css 의 .crew-font-* ) */
export function cardFontClass(style: string | null | undefined): string {
  return `crew-font-${normalizeFontStyle(style)}`;
}

/** 구독(무료 체험 포함) 중인 크루만 카드 꾸미기 적용 가능 */
export function canUseCardStyles(status: string | null | undefined): boolean {
  return status === "trialing" || status === "active";
}
