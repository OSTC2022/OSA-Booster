/**
 * VDOT · LT1/LT2 상세 분석 — 심박 구간·역치·세션 계산 (순수 함수, 서버·클라이언트 공용)
 *
 *  · 구간 비율은 최대심박수(HRmax) 기준 %HRmax 이며, 안정시 심박수(HRrest)를 입력하고
 *    카르보넨 토글을 켜면 %HRR(심박 여유량) 기준으로 같은 비율을 다시 계산한다.
 *  · 경계값 반올림: Math.round(hrMax × pct / 100) — 예) HRmax 175·82% = 144, 88% = 154.
 *  · 이 파일의 값은 모두 "최대심박수 비율 기반 추정치"다. 개인별 역치 측정 결과가 아니다.
 */

export type HrZoneKey = "z1" | "z2" | "z3" | "subThreshold" | "threshold" | "race10k" | "vo2max";

export type HrZoneDef = {
  key: HrZoneKey;
  /** 화면 표기 이름 (예: "Z1 · 회복 조깅") */
  name: string;
  /** 짧은 이름 (아이콘·접근성용) */
  shortName: string;
  /** 하한 % (HRmax 또는 HRR) */
  loPct: number;
  /** 상한 % */
  hiPct: number;
  /** 컬러 바 색 */
  color: string;
  /** 나란히 매칭하는 VDOT 훈련 페이스 (Daniels E/M/T/I) */
  paceKey: "E" | "M" | "T" | "I";
  paceName: string;
  /** 선택한 러닝 강도가 이 구간에 들어왔을 때의 추정 문구 */
  estimateLabel: string;
};

export const HR_ZONE_DEFS: HrZoneDef[] = [
  {
    key: "z1",
    name: "Z1 · 회복 조깅",
    shortName: "회복 조깅",
    loPct: 55,
    hiPct: 65,
    color: "#94a3b8",
    paceKey: "E",
    paceName: "Easy",
    estimateLabel: "회복 조깅 영역으로 추정",
  },
  {
    key: "z2",
    name: "Z2 · 유산소 베이스",
    shortName: "유산소 베이스",
    loPct: 65,
    hiPct: 75,
    color: "#3b82f6",
    paceKey: "E",
    paceName: "Easy",
    estimateLabel: "저강도 유산소 훈련 영역으로 추정",
  },
  {
    key: "z3",
    name: "Z3 · 지속주",
    shortName: "지속주",
    loPct: 75,
    hiPct: 82,
    color: "#22c55e",
    paceKey: "M",
    paceName: "Marathon",
    estimateLabel: "지속주(템포) 영역으로 추정",
  },
  {
    key: "subThreshold",
    name: "Sub-Threshold · 역치 이하",
    shortName: "역치 이하",
    loPct: 82,
    hiPct: 88,
    color: "#a3b018",
    paceKey: "T",
    paceName: "Threshold",
    estimateLabel: "역치 이하(Sub-Threshold) 영역으로 추정",
  },
  {
    key: "threshold",
    name: "Threshold · 젖산역치",
    shortName: "젖산역치",
    loPct: 88,
    hiPct: 92,
    color: "#f59e0b",
    paceKey: "T",
    paceName: "Threshold",
    estimateLabel: "젖산역치 영역으로 추정",
  },
  {
    key: "race10k",
    name: "10km 레이스 강도",
    shortName: "10km 레이스",
    loPct: 92,
    hiPct: 95,
    color: "#f97316",
    paceKey: "I",
    paceName: "Interval",
    estimateLabel: "10km 레이스 강도 영역으로 추정",
  },
  {
    key: "vo2max",
    name: "VO₂max · 고강도",
    shortName: "VO₂max",
    loPct: 95,
    hiPct: 100,
    color: "#ef4444",
    paceKey: "I",
    paceName: "Interval",
    estimateLabel: "VO₂max 고강도 영역으로 추정",
  },
];

/** 화면 기본값 — 스크린샷과 같은 최대심박수 가정값 */
export const DEFAULT_HR_MAX = 175;
export const HR_MAX_MIN = 140;
export const HR_MAX_MAX = 210;
export const HR_REST_MIN = 30;
export const HR_REST_MAX = 100;

/** LT1(유산소 역치) 추정 비율 — Z3 지속주 구간 75~82% */
export const LT1_PCT = { lo: 75, hi: 82 } as const;
/** LT2(두 번째 젖산역치) 추정 비율 — Threshold 구간 88~92% */
export const LT2_PCT = { lo: 88, hi: 92 } as const;

export function clampHrMax(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_HR_MAX;
  return Math.min(HR_MAX_MAX, Math.max(HR_MAX_MIN, Math.round(value)));
}

/** 안정시 심박수 입력값이 유효한지 (30~100 bpm, 최대심박수보다 충분히 낮아야 함) */
export function isValidHrRest(hrRest: number | null | undefined, hrMax: number): boolean {
  if (hrRest == null || !Number.isFinite(hrRest)) return false;
  return hrRest >= HR_REST_MIN && hrRest <= HR_REST_MAX && hrRest <= hrMax - 20;
}

/** 카르보넨 토글을 실제로 적용할지 — 안정시 심박수가 유효하고 토글이 켜졌을 때만 */
export function karvonenActive(
  hrMax: number,
  hrRest: number | null | undefined,
  useKarvonen: boolean,
): boolean {
  return Boolean(useKarvonen) && isValidHrRest(hrRest, hrMax);
}

/** 비율(%) → bpm. 카르보넨이면 HRrest + (HRmax − HRrest) × pct/100 */
export function hrAtPercent(
  hrMax: number,
  pct: number,
  hrRest?: number | null,
  useKarvonen = false,
): number {
  if (karvonenActive(hrMax, hrRest, useKarvonen)) {
    const rest = Number(hrRest);
    return Math.round(rest + ((hrMax - rest) * pct) / 100);
  }
  return Math.round((hrMax * pct) / 100);
}

export type HrZone = HrZoneDef & {
  /** 구간 하한 bpm */
  low: number;
  /** 구간 상한 bpm */
  high: number;
  /** 바 트랙(0~HRmax) 위 시작 위치 % */
  leftPct: number;
  /** 바 트랙 위 폭 % */
  widthPct: number;
};

export function buildHrZones(input: {
  hrMax: number;
  hrRest?: number | null;
  useKarvonen?: boolean;
}): HrZone[] {
  const hrMax = clampHrMax(input.hrMax);
  const useKarvonen = Boolean(input.useKarvonen);
  return HR_ZONE_DEFS.map((def) => {
    const low = hrAtPercent(hrMax, def.loPct, input.hrRest, useKarvonen);
    const high = hrAtPercent(hrMax, def.hiPct, input.hrRest, useKarvonen);
    return {
      ...def,
      low,
      high,
      leftPct: Math.max(0, Math.min(100, (low / hrMax) * 100)),
      widthPct: Math.max(1.2, Math.min(100, ((high - low) / hrMax) * 100)),
    };
  });
}

export type LtRanges = {
  lt1: { low: number; high: number };
  lt2: { low: number; high: number };
};

/** 추정 LT1(75~82%) · LT2(88~92%) 심박수 — HRmax·카르보넨 설정에 따라 함께 변한다 */
export function buildLtRanges(input: {
  hrMax: number;
  hrRest?: number | null;
  useKarvonen?: boolean;
}): LtRanges {
  const hrMax = clampHrMax(input.hrMax);
  return {
    lt1: {
      low: hrAtPercent(hrMax, LT1_PCT.lo, input.hrRest, input.useKarvonen),
      high: hrAtPercent(hrMax, LT1_PCT.hi, input.hrRest, input.useKarvonen),
    },
    lt2: {
      low: hrAtPercent(hrMax, LT2_PCT.lo, input.hrRest, input.useKarvonen),
      high: hrAtPercent(hrMax, LT2_PCT.hi, input.hrRest, input.useKarvonen),
    },
  };
}

export type RunIntensity = {
  /** 표시용 강도 % (소수 1자리 반올림) */
  percent: number;
  /** "hrmax" | "hrr" */
  mode: "hrmax" | "hrr";
  /** 구간 판정에 쓰는 0~100 클램프 값 */
  clamped: number;
};

/** 선택한 러닝의 평균 심박수 → 강도 % */
export function computeRunIntensity(input: {
  avgHr: number | null | undefined;
  hrMax: number;
  hrRest?: number | null;
  useKarvonen?: boolean;
}): RunIntensity | null {
  const avgHr = Number(input.avgHr);
  if (!Number.isFinite(avgHr) || avgHr <= 0) return null;
  const hrMax = clampHrMax(input.hrMax);
  const useHrr = karvonenActive(hrMax, input.hrRest, Boolean(input.useKarvonen));
  if (useHrr) {
    const rest = Number(input.hrRest);
    const raw = ((avgHr - rest) / (hrMax - rest)) * 100;
    const percent = Math.round(raw * 10) / 10;
    return { percent, mode: "hrr", clamped: Math.max(0, Math.min(100, raw)) };
  }
  const raw = (avgHr / hrMax) * 100;
  const percent = Math.round(raw * 10) / 10;
  return { percent, mode: "hrmax", clamped: Math.max(0, Math.min(100, raw)) };
}

/** 강도 %가 속하는 심박 구간 (마지막 구간은 100% 포함, 첫 구간 미만은 null) */
export function zoneForPercent(pct: number): HrZoneDef | null {
  if (!Number.isFinite(pct)) return null;
  for (let i = HR_ZONE_DEFS.length - 1; i >= 0; i -= 1) {
    const def = HR_ZONE_DEFS[i];
    if (pct >= def.loPct && pct <= def.hiPct) return def;
  }
  if (pct > HR_ZONE_DEFS[HR_ZONE_DEFS.length - 1].hiPct) {
    return HR_ZONE_DEFS[HR_ZONE_DEFS.length - 1];
  }
  return null;
}

/** 강도 %에 대한 추정 문구 — 구간 밖(55% 미만)이면 회복 영역으로 안내 */
export function estimateZoneLabel(pct: number): string {
  const zone = zoneForPercent(pct);
  if (zone) return zone.estimateLabel;
  if (pct < HR_ZONE_DEFS[0].loPct) return "매우 낮은 강도 · 회복 영역으로 추정";
  return HR_ZONE_DEFS[HR_ZONE_DEFS.length - 1].estimateLabel;
}

export const SESSION_SET_OPTIONS = [2, 3, 4] as const;
export type SessionSetCount = (typeof SESSION_SET_OPTIONS)[number];

export type ThresholdSessionBlock = {
  id: string;
  name: string;
  detail: string;
  minutes: number;
  color: string;
};

export type ThresholdSession = {
  title: string;
  subtitle: string;
  sets: number;
  blocks: ThresholdSessionBlock[];
  totalMinutes: number;
  mainMinutes: number;
};

const SET_COLORS = ["#22c55e", "#a3b018", "#f59e0b", "#ef4444", "#dc2626"];

/**
 * Sub-Threshold 역치 세션 처방.
 *  · 워밍업 15분(Z2) → 1~N세트 12분 → 세트 사이 회복 조깅 2분 → 쿨다운 10분
 *  · 세트 목표 심박은 Sub-Threshold 구간(82~88%) 안에서 세트마다 1.5%p씩 살짝 올린다
 *    (1세트 82.8~85.8% · 2세트 84.3~87.3% · 3세트 85.8~88.8% · 4세트 87.3~90.3%)
 *    → HRmax 175 기준 1세트 145~150 · 2세트 148~153 · 3세트 150~155 bpm (스크린샷과 동일)
 */
export function buildThresholdSession(input: {
  hrMax: number;
  hrRest?: number | null;
  useKarvonen?: boolean;
  sets?: number;
}): ThresholdSession {
  const hrMax = clampHrMax(input.hrMax);
  const useKarvonen = Boolean(input.useKarvonen);
  const sets = Math.max(2, Math.min(4, Math.round(Number(input.sets ?? 3))));
  const at = (pct: number) => hrAtPercent(hrMax, pct, input.hrRest, useKarvonen);

  const blocks: ThresholdSessionBlock[] = [];
  blocks.push({
    id: "warmup",
    name: "워밍업",
    detail: `${at(65)}~${at(75)} bpm`,
    minutes: 15,
    color: "#3b82f6",
  });

  for (let i = 0; i < sets; i += 1) {
    const center = 84.3 + 1.5 * i;
    const low = at(center - 1.5);
    const high = Math.min(hrMax, at(center + 1.5));
    blocks.push({
      id: `set-${i + 1}`,
      name: `${i + 1}세트`,
      detail: `${low}~${high} bpm`,
      minutes: 12,
      color: SET_COLORS[Math.min(i, SET_COLORS.length - 1)],
    });
    if (i < sets - 1) {
      blocks.push({
        id: `recover-${i + 1}`,
        name: "회복 조깅",
        detail: "편안한 강도",
        minutes: 2,
        color: "#94a3b8",
      });
    }
  }

  blocks.push({
    id: "cooldown",
    name: "쿨다운",
    detail: "편안한 강도",
    minutes: 10,
    color: "#3b82f6",
  });

  const totalMinutes = blocks.reduce((sum, b) => sum + b.minutes, 0);
  return {
    title: `Sub-Threshold 12분 × ${sets}`,
    subtitle: "트레드밀 훈련 · 정상 훈련기 기준 예시",
    sets,
    blocks,
    totalMinutes,
    mainMinutes: 12 * sets,
  };
}

/** mm:ss 페이스 표기 (예: 4'37") */
export function formatPaceMinSec(secPerKm: number): string {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return "-";
  const rounded = Math.round(secPerKm);
  const minutes = Math.floor(rounded / 60);
  const seconds = rounded % 60;
  return `${minutes}'${String(seconds).padStart(2, "0")}"`;
}

/** 페이스 구간 표기 — 빠른 쪽~느린 쪽 (예: 4'10"~4'55") */
export function formatPaceRange(fastSecPerKm: number, slowSecPerKm: number): string {
  return `${formatPaceMinSec(fastSecPerKm)}~${formatPaceMinSec(slowSecPerKm)}`;
}

export type LactatePoint = {
  /** 운동강도 % (50~100 %HRmax 환산) */
  pct: number;
  /** 예시 젖산 농도 mmol/L */
  lactate: number;
};

export const LACTATE_DOMAIN = { from: 50, to: 100, maxMmol: 13 } as const;
export const LT_MID_PCT = {
  lt1: (LT1_PCT.lo + LT1_PCT.hi) / 2, // 78.5
  lt2: (LT2_PCT.lo + LT2_PCT.hi) / 2, // 90
} as const;

/**
 * "운동강도에 따른 혈중 젖산 변화" 예시 곡선.
 *  · 생리학적 개념 설명용 가상 곡선(사람마다 실제 값은 다름)
 *  · t = (강도% − 50) / 50, lactate = 1.2 + 3.31·t³ + 7.99·t⁸
 *    → LT1(78.5%) 부근 ≈ 1.9 mmol/L, LT2(90%) 부근 ≈ 4.2 mmol/L, 100% ≈ 12.5 mmol/L
 */
export function lactateAtPct(pct: number): number {
  const t = Math.max(0, Math.min(1, (pct - LACTATE_DOMAIN.from) / (LACTATE_DOMAIN.to - LACTATE_DOMAIN.from)));
  return 1.2 + 3.31 * t ** 3 + 7.99 * t ** 8;
}

export function buildLactateCurve(step = 1): LactatePoint[] {
  const points: LactatePoint[] = [];
  for (let pct = LACTATE_DOMAIN.from; pct <= LACTATE_DOMAIN.to; pct += step) {
    points.push({ pct, lactate: Math.round(lactateAtPct(pct) * 100) / 100 });
  }
  return points;
}

/** DevOps 체크리스트 상태 */
export type ChecklistState = "ok" | "partial" | "missing";
