/**
 * 크루 룰 계산 코어 — 외부 import 없는 순수 함수 모음.
 *  · 개인 마일리지(내 훈련 러닝 기록 · MY CARD · 누적 통계)는 항상 실제 원거리(distance_km) 100%다.
 *    어떤 룰도 개인 기록을 자르거나 부풀리지 않는다.
 *  · 아래 룰(최소 거리 · 일일 상한 · 주말 배수 · 인정 종목)은
 *    "진행 중(active) 시즌에 참전(entry)한 크루"의 시즌/대항전 점수(season_counted_km)에만 적용된다.
 *  · 설정하지 않은 값(NULL · 빈 값)은 제한 없음이다:
 *      minDistanceKm 0 · dailyMaxKm null(무제한) · weekendBonusMultiplier 1 · allowedTypes 전체.
 */

/** 크루대항전 인정 종목 분류 */
export const ACTIVITY_CATEGORIES = [
  "OUTDOOR_RUN",
  "TREADMILL_RUN",
  "TRAIL_RUN",
  "TRACK_RUN",
] as const;

export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ActivityCategory, string> = {
  OUTDOOR_RUN: "야외 러닝",
  TREADMILL_RUN: "트레드밀",
  TRAIL_RUN: "트레일 러닝",
  TRACK_RUN: "트랙 러닝",
};

export const CATEGORY_EMOJI: Record<ActivityCategory, string> = {
  OUTDOOR_RUN: "🏃",
  TREADMILL_RUN: "🛞",
  TRAIL_RUN: "⛰️",
  TRACK_RUN: "🏟️",
};

export type RuleConfig = {
  allowedTypes: string[];
  /** 0 = 최소 거리 제한 없음 */
  minDistanceKm: number;
  /** null = 일일 상한 없음(무제한) */
  dailyMaxKm: number | null;
  /** 1 = 주말 배수 없음 */
  weekendBonusMultiplier: number;
};

export type RuleConfigSource = {
  allowed_types?: string[] | null;
  min_distance_km?: number | string | null;
  daily_max_km?: number | string | null;
  weekend_bonus_multiplier?: number | string | null;
};

export type RuleEvaluation = {
  accepted: boolean;
  /** 룰 적용 후 인정 거리(km) — 시즌/대항전 점수에만 쓴다 */
  creditedKm: number;
  /** 요일 보너스까지 적용한 값(일일 상한 전) */
  baseKm: number;
  multiplier: number;
  cappedByDailyMax: boolean;
  reason: string | null;
  note: string;
};

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isActivityCategory(value: unknown): value is ActivityCategory {
  return (
    typeof value === "string" &&
    (ACTIVITY_CATEGORIES as readonly string[]).includes(value)
  );
}

function isWeekendDateKey(dateKey: string): boolean {
  const [y, m, d] = dateKey.slice(0, 10).split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd === 0 || wd === 6;
}

/** 설정 값 파싱 — NULL · 빈 문자열 · 숫자가 아니면 null(미설정) */
export function parseRuleNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** 아무것도 설정하지 않은 기본 룰 — 제한 없음 · 1.0배 · 전체 종목 */
export function defaultRuleConfig(): RuleConfig {
  return {
    allowedTypes: [...ACTIVITY_CATEGORIES],
    minDistanceKm: 0,
    dailyMaxKm: null,
    weekendBonusMultiplier: 1,
  };
}

export function toRuleConfig(source: RuleConfigSource | null | undefined): RuleConfig {
  const allowed = Array.isArray(source?.allowed_types)
    ? source!.allowed_types!.filter(isActivityCategory)
    : [];
  return {
    allowedTypes: allowed.length > 0 ? allowed : [...ACTIVITY_CATEGORIES],
    minDistanceKm: Math.max(0, parseRuleNumber(source?.min_distance_km) ?? 0),
    dailyMaxKm: (() => {
      const v = parseRuleNumber(source?.daily_max_km);
      return v !== null && v > 0 ? v : null;
    })(),
    weekendBonusMultiplier: Math.max(1, parseRuleNumber(source?.weekend_bonus_multiplier) ?? 1),
  };
}

/**
 * 크루 오버라이드(entry, 있으면) + 시즌 기본값(season)으로 최종 룰을 만든다.
 * 각 항목은 entry 값이 설정돼 있으면 entry, 아니면 season, 둘 다 미설정이면 "제한 없음".
 */
export function resolveRules(
  season: RuleConfigSource | null | undefined,
  entry?: RuleConfigSource | null,
): RuleConfig {
  const seasonCfg = toRuleConfig(season);
  const entryAllowed = Array.isArray(entry?.allowed_types)
    ? entry!.allowed_types!.filter(isActivityCategory)
    : [];
  const entryMin = parseRuleNumber(entry?.min_distance_km);
  const entryMax = parseRuleNumber(entry?.daily_max_km);
  const entryBonus = parseRuleNumber(entry?.weekend_bonus_multiplier);
  return {
    allowedTypes: entryAllowed.length > 0 ? entryAllowed : seasonCfg.allowedTypes,
    minDistanceKm: entryMin !== null ? Math.max(0, entryMin) : seasonCfg.minDistanceKm,
    dailyMaxKm: entryMax !== null ? (entryMax > 0 ? entryMax : null) : seasonCfg.dailyMaxKm,
    weekendBonusMultiplier:
      entryBonus !== null ? Math.max(1, entryBonus) : seasonCfg.weekendBonusMultiplier,
  };
}

/**
 * 시즌/대항전 점수용 룰 평가.
 * 설정하지 않은 룰은 아무 제한도 하지 않는다(상한 null = 무제한, 최소 0 = 컷 없음, 배수 1 = 그대로).
 */
export function evaluateRules(input: {
  category: ActivityCategory;
  distanceKm: number;
  dateKey: string;
  rules: RuleConfig;
  /** 같은 날 이미 시즌 점수로 인정된 거리 합계(km) */
  creditedSoFarKm: number;
}): RuleEvaluation {
  const { category, distanceKm, dateKey, rules } = input;

  if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
    return reject("거리를 확인해 주세요.");
  }
  if (!rules.allowedTypes.includes(category)) {
    return reject(`${CATEGORY_LABELS[category]}은(는) 이번 시즌 인정 종목이 아닙니다.`);
  }
  if (rules.minDistanceKm > 0 && distanceKm < rules.minDistanceKm) {
    return reject(`최소 인정 거리(${rules.minDistanceKm}km)에 미달합니다.`);
  }

  const weekend = isWeekendDateKey(dateKey);
  const multiplier = weekend ? Math.max(1, rules.weekendBonusMultiplier) : 1;
  const baseKm = round2(distanceKm * multiplier);

  let creditedKm = baseKm;
  let capped = false;
  const cap = rules.dailyMaxKm;
  if (cap !== null && Number.isFinite(cap) && cap > 0) {
    const remaining = round2(Math.max(0, cap - input.creditedSoFarKm));
    if (remaining <= 0) {
      return reject(`일일 인정 상한(${cap}km)에 이미 도달했습니다.`);
    }
    capped = baseKm > remaining;
    creditedKm = round2(Math.min(baseKm, remaining));
  }

  const parts: string[] = [];
  if (weekend && multiplier > 1) parts.push(`주말 ${multiplier}배 적용`);
  if (capped) parts.push(`일일 상한 ${cap}km까지만 인정`);

  return {
    accepted: true,
    creditedKm,
    baseKm,
    multiplier,
    cappedByDailyMax: capped,
    reason: null,
    note: parts.join(" · "),
  };
}

function reject(reason: string): RuleEvaluation {
  return {
    accepted: false,
    creditedKm: 0,
    baseKm: 0,
    multiplier: 1,
    cappedByDailyMax: false,
    reason,
    note: reason,
  };
}

/** 룰 칩 표시용 문구 — 미설정(NULL)은 "없음"으로 담백하게 */
export function ruleChipLabels(rules: RuleConfig): string[] {
  const types = rules.allowedTypes.length > 0 ? rules.allowedTypes.join(" · ") : "없음";
  return [
    `인정 종목 ${types}`,
    rules.minDistanceKm > 0 ? `최소 거리 ${rules.minDistanceKm}km` : "최소 거리 없음",
    rules.dailyMaxKm !== null ? `일일 최대 인정 ${rules.dailyMaxKm}km` : "일일 상한 없음",
    rules.weekendBonusMultiplier > 1 ? `주말 ${rules.weekendBonusMultiplier}배 보너스` : "주말 배수 없음",
  ];
}
