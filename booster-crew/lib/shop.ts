/**
 * 크루허브 스토어(/shop) — 클라이언트·서버 공용 상수/헬퍼
 */

export const SHOP_CATEGORIES = [
  { id: "shoes", label: "러닝화" },
  { id: "socks", label: "양말" },
  { id: "apparel", label: "의류" },
  { id: "accessory", label: "액세서리" },
  { id: "nutrition", label: "보충·영양" },
  { id: "recovery", label: "회복·케어" },
  { id: "gear", label: "장비" },
] as const;

export type ShopCategoryId = (typeof SHOP_CATEGORIES)[number]["id"];

export function isShopCategory(value: unknown): value is ShopCategoryId {
  return SHOP_CATEGORIES.some((c) => c.id === value);
}

export function shopCategoryLabel(id: string | null | undefined): string {
  return SHOP_CATEGORIES.find((c) => c.id === id)?.label ?? "장비";
}

export const COUPON_CONDITIONS = [
  { id: "top_crew", label: "대항전 상위 크루" },
  { id: "active_member", label: "활동 우수 크루원" },
  { id: "all", label: "전체 크루원" },
] as const;

export type CouponConditionId = (typeof COUPON_CONDITIONS)[number]["id"];

export function isCouponCondition(value: unknown): value is CouponConditionId {
  return value === "top_crew" || value === "active_member" || value === "all";
}

export function couponConditionLabel(id: string | null | undefined): string {
  return COUPON_CONDITIONS.find((c) => c.id === id)?.label ?? "쿠폰 대상";
}

export type ShopCouponRules = {
  enabled: boolean;
  /** 대항전 상위 크루 수 (1~20) — 이 안에 들면 topCrewRate% 쿠폰 */
  topCrewCount: number;
  topCrewRate: number;
  topCrewCode: string;
  /** 최근 activeDays일 동안 activeKm 이상 달리면 activeRate% 쿠폰 */
  activeKm: number;
  activeDays: number;
  activeRate: number;
  activeCode: string;
};

export const DEFAULT_SHOP_COUPON_RULES: ShopCouponRules = {
  enabled: true,
  topCrewCount: 3,
  topCrewRate: 20,
  topCrewCode: "CREWHUB20",
  activeKm: 30,
  activeDays: 30,
  activeRate: 10,
  activeCode: "CREWHUB10",
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function cleanCode(value: unknown, fallback: string): string {
  const raw = String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 24);
  return raw.length >= 2 ? raw : fallback;
}

export function normalizeCouponRules(value: unknown): ShopCouponRules {
  const src = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const d = DEFAULT_SHOP_COUPON_RULES;
  return {
    enabled: src.enabled === undefined ? d.enabled : src.enabled !== false,
    topCrewCount: clampInt(src.topCrewCount, 1, 20, d.topCrewCount),
    topCrewRate: 20,
    topCrewCode: cleanCode(src.topCrewCode, d.topCrewCode),
    activeKm: clampInt(src.activeKm, 0, 1000, d.activeKm),
    activeDays: clampInt(src.activeDays, 1, 365, d.activeDays),
    activeRate: 10,
    activeCode: cleanCode(src.activeCode, d.activeCode),
  };
}

/**
 * 회원 등급 키 — 쿠폰 발급 자격 판정에 사용
 *  · top_crew: 대항전 상위 크루 크루원
 *  · active_member: 최근 activeDays일 마일리지가 기준 이상인 크루원
 *  · none: 로그인한 승인 크루원이지만 아직 기준 미달
 *  · crewless: 로그인했지만 소속 승인 크루 없음(무소속·승인 대기)
 *  · guest: 비로그인
 */
export type ShopTierKey = "top_crew" | "active_member" | "none" | "crewless" | "guest";

export function tierQualifiesForCondition(tierKey: ShopTierKey, condition: CouponConditionId | null | undefined): boolean {
  if (!condition) return false;
  if (tierKey === "guest" || tierKey === "crewless" || tierKey === "none") return false;
  if (condition === "all") return true;
  if (condition === "active_member") return tierKey === "active_member" || tierKey === "top_crew";
  if (condition === "top_crew") return tierKey === "top_crew";
  return false;
}

/** 상품에 표시할 쿠폰 코드 — 상품 전용 코드가 있으면 우선, 없으면 등급별 기본 코드 */
export function couponCodeForProduct(
  product: { coupon_rate: number | null; coupon_code: string | null },
  rules: ShopCouponRules,
): string {
  const own = String(product.coupon_code ?? "").trim().toUpperCase();
  if (own) return own;
  return product.coupon_rate === 20 ? rules.topCrewCode : rules.activeCode;
}

export function couponConditionHint(condition: CouponConditionId | null | undefined, rules: ShopCouponRules): string {
  if (condition === "top_crew") return `대항전 상위 ${rules.topCrewCount}위 크루 전용`;
  if (condition === "active_member") return `최근 ${rules.activeDays}일 ${rules.activeKm}km 이상 달린 크루원 전용`;
  if (condition === "all") return "승인된 크루원 누구나";
  return "";
}

/** 외부 링크 안전 검증 — http(s)만 허용 */
export function isSafeHttpUrl(value: string | null | undefined): boolean {
  const raw = String(value ?? "").trim();
  if (!raw) return false;
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
