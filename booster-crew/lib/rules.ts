import { isWeekendDateKey } from "@/lib/kst";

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
  minDistanceKm: number;
  dailyMaxKm: number;
  weekendBonusMultiplier: number;
};

export type RuleEvaluation = {
  accepted: boolean;
  /** 룰 적용 후 인정 거리(km) */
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

export function categoryLabel(value: string | null | undefined): string {
  if (isActivityCategory(value)) return CATEGORY_LABELS[value];
  return "러닝";
}

export function evaluateRules(input: {
  category: ActivityCategory;
  distanceKm: number;
  dateKey: string;
  rules: RuleConfig;
  /** 같은 날 이미 인정된 거리 합계(km) */
  creditedSoFarKm: number;
}): RuleEvaluation {
  const { category, distanceKm, dateKey, rules } = input;

  if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
    return reject("거리를 확인해 주세요.");
  }
  if (!rules.allowedTypes.includes(category)) {
    return reject(`${CATEGORY_LABELS[category]}은(는) 이번 시즌 인정 종목이 아닙니다.`);
  }
  if (distanceKm < rules.minDistanceKm) {
    return reject(`최소 인정 거리(${rules.minDistanceKm}km)에 미달합니다.`);
  }

  const weekend = isWeekendDateKey(dateKey);
  const multiplier = weekend ? Math.max(1, rules.weekendBonusMultiplier) : 1;
  const baseKm = round2(distanceKm * multiplier);

  const remaining = round2(Math.max(0, rules.dailyMaxKm - input.creditedSoFarKm));
  if (remaining <= 0) {
    return reject(`일일 인정 상한(${rules.dailyMaxKm}km)에 이미 도달했습니다.`);
  }

  const capped = baseKm > remaining;
  const creditedKm = round2(Math.min(baseKm, remaining));
  const parts: string[] = [];
  if (weekend && multiplier > 1) parts.push(`주말 ${multiplier}배 적용`);
  if (capped) parts.push(`일일 상한 ${rules.dailyMaxKm}km까지만 인정`);
  else if (input.creditedSoFarKm > 0) parts.push(`오늘 누적 ${round2(input.creditedSoFarKm + creditedKm)}km`);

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

function normalizeToken(value: string | null | undefined): string {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

/**
 * Garmin 활동 종목을 크루대항전 4개 분류로 매핑한다.
 * 러닝이 아니면 null.
 */
export function classifyGarminActivity(
  activityType: string | null | undefined,
  activityName?: string | null,
): ActivityCategory | null {
  const raw = normalizeToken(activityType);
  const rawUpper = `${activityType ?? ""} ${activityName ?? ""}`.toUpperCase();

  if (raw) {
    if (/WHEELCHAIR|CYCLING|BIKE|SWIM|WALK|HIKING|YOGA|STRENGTH/.test(raw) && !raw.includes("RUN")) {
      return null;
    }
    if (/TREADMILL|INDOOR|VIRTUAL/.test(raw)) return "TREADMILL_RUN";
    if (/TRAIL/.test(raw)) return "TRAIL_RUN";
    if (/TRACK/.test(raw)) return "TRACK_RUN";
    if (
      raw === "RUN" ||
      raw === "RUNNING" ||
      /(^|_)RUN(NING)?($|_)/.test(raw) ||
      /ROAD_RUNNING|ULTRA_RUN|INTERVAL_RUNNING/.test(raw)
    ) {
      return "OUTDOOR_RUN";
    }
  }

  if (/트레드밀|실내\s*러닝|TREADMILL|INDOOR/i.test(rawUpper)) return "TREADMILL_RUN";
  if (/트레일|TRAIL/i.test(rawUpper)) return "TRAIL_RUN";
  if (/트랙|TRACK\s*RUN/i.test(rawUpper)) return "TRACK_RUN";
  if (
    /러닝|달리기|RUNNING|\bRUN\b/i.test(rawUpper) &&
    !/WALK|BIKE|CYCLE|SWIM|걷기|수영|사이클/i.test(rawUpper)
  ) {
    return "OUTDOOR_RUN";
  }
  return null;
}

export function toRuleConfig(source: {
  allowed_types?: string[] | null;
  min_distance_km?: number | string | null;
  daily_max_km?: number | string | null;
  weekend_bonus_multiplier?: number | string | null;
}): RuleConfig {
  const allowed = Array.isArray(source.allowed_types)
    ? source.allowed_types.filter(isActivityCategory)
    : [...ACTIVITY_CATEGORIES];
  return {
    allowedTypes: allowed,
    minDistanceKm: Number(source.min_distance_km ?? 1),
    dailyMaxKm: Number(source.daily_max_km ?? 20),
    weekendBonusMultiplier: Number(source.weekend_bonus_multiplier ?? 1),
  };
}

/** 크루 오버라이드(있으면) + 시즌 기본값으로 최종 룰을 만든다 */
export function resolveRules(
  season: {
    allowed_types?: string[] | null;
    min_distance_km?: number | string | null;
    daily_max_km?: number | string | null;
    weekend_bonus_multiplier?: number | string | null;
  },
  entry?: {
    allowed_types?: string[] | null;
    min_distance_km?: number | string | null;
    daily_max_km?: number | string | null;
    weekend_bonus_multiplier?: number | string | null;
  } | null,
): RuleConfig {
  const entryAllowed = Array.isArray(entry?.allowed_types)
    ? entry!.allowed_types.filter(isActivityCategory)
    : null;
  return {
    allowedTypes:
      entryAllowed && entryAllowed.length > 0
        ? entryAllowed
        : toRuleConfig(season).allowedTypes,
    minDistanceKm: Number(entry?.min_distance_km ?? season.min_distance_km ?? 1),
    dailyMaxKm: Number(entry?.daily_max_km ?? season.daily_max_km ?? 20),
    weekendBonusMultiplier: Number(
      entry?.weekend_bonus_multiplier ?? season.weekend_bonus_multiplier ?? 1,
    ),
  };
}
