import { formatDuration } from "@/lib/format";
import { addDaysToDateKey, formatShortDate, todayKstDateKey } from "@/lib/kst";
import { buildVdotResultFromVdot, formatPace, formatRaceTime, vdotFromRace } from "@/lib/vdot";

export type VdotTrainingSummary = {
  vdot: number;
  vdotLabel: string;
  level: string;
  levelHint: string;
  /** VDOT는 가민 실제 러닝 기록만으로 산출한다 (수기 PB 미사용) */
  source: "garmin";
  sourceDetail: string;
  garminVdot: number | null;
  garminDetail: string | null;
  analyzedRuns: number;
  recentWeeklyKm: number | null;
  weeklyTips: string[];
  zones: {
    key: string;
    name: string;
    purpose: string;
    detail: string;
    fastPace: string;
    slowPace: string;
  }[];
  predictions: {
    key: string;
    label: string;
    time: string;
    pace: string;
  }[];
};

export type GarminTrainingLog = {
  activity_date: string;
  distance_km: number | string | null;
  duration_seconds: number | null;
  activity_type?: string | null;
};

/** VDOT 산출에 사용하는 가민 기록 기간(오늘 포함 최근 90일) */
export const VDOT_WINDOW_DAYS = 90;
/** VDOT 산출 최소 거리(km) */
export const VDOT_MIN_DISTANCE_KM = 3;
/** 신뢰도가 높은 5km 이상 기록을 우선 사용 */
export const VDOT_PREFERRED_DISTANCE_KM = 5;

/**
 * VDOT 산출에 쓸 수 있는 가민 러닝 종목인지 판별한다.
 * 트레드밀·실내(가상) 러닝은 실외 페이스와 차이가 커서 제외하고,
 * 야외 러닝·트레일·트랙 러닝 등 실제 실외 러닝 기록만 사용한다.
 */
function isOutdoorRunningType(activityType: string | null | undefined): boolean {
  const raw = String(activityType ?? "").trim().toUpperCase();
  if (!raw) return true;
  if (/TREADMILL|INDOOR|VIRTUAL/.test(raw)) return false;
  if (/WALK|HIKE|HIKING|BIKE|CYCLE|CYCLING|SWIM|STRENGTH|YOGA/.test(raw) && !/RUN/.test(raw)) {
    return false;
  }
  return true;
}

/**
 * 가민 실제 러닝 데이터로부터 VDOT를 자동 산정 → E·M·T·I·R 훈련 페이스 구성
 * · 수기 입력 PB는 VDOT 산출에 사용하지 않는다 (프로필 참고용).
 * · 최근 90일 이내 · 실외 러닝 · 3km 이상 가민 기록을 분석한다.
 * · 5km 이상 기록이 있으면 그중, 없으면 3km 이상 기록 중 가장 좋은(VDOT가 가장 높은) 기록을 사용한다.
 * · 사용할 가민 기록이 없으면 null을 반환해 화면에서 가민 연동 안내를 보여 준다.
 */
export function computeVdotTrainingSummary(input: {
  garminLogs: GarminTrainingLog[];
  /** 기준일 KST 날짜 키(YYYY-MM-DD). 생략 시 오늘(KST) */
  today?: string;
}): VdotTrainingSummary | null {
  const today = input.today ?? todayKstDateKey();
  const startDate = addDaysToDateKey(today, -(VDOT_WINDOW_DAYS - 1));

  const recent = input.garminLogs
    .map((log) => ({
      date: String(log.activity_date ?? "").slice(0, 10),
      km: Number(log.distance_km ?? 0),
      sec: Number(log.duration_seconds ?? 0),
      type: log.activity_type ?? null,
    }))
    .filter(
      (log) =>
        /^\d{4}-\d{2}-\d{2}$/.test(log.date) &&
        log.date >= startDate &&
        log.date <= today &&
        isOutdoorRunningType(log.type) &&
        log.km >= VDOT_MIN_DISTANCE_KM &&
        log.sec > 0,
    );

  if (recent.length === 0) return null;

  const poolPreferred = recent.filter((log) => log.km >= VDOT_PREFERRED_DISTANCE_KM);
  const pool = poolPreferred.length > 0 ? poolPreferred : recent;

  let garminVdot: number | null = null;
  let garminDetail: string | null = null;
  for (const log of pool) {
    const meters = log.km * 1000;
    const vdot = vdotFromRace(meters, log.sec);
    if (!Number.isFinite(vdot) || vdot < 18 || vdot > 95) continue;
    const pace = log.sec / log.km;
    if (garminVdot === null || vdot > garminVdot) {
      garminVdot = vdot;
      garminDetail = `${formatShortDate(log.date)} · ${log.km.toFixed(2).replace(/\.?0+$/, "")}km · ${formatDuration(log.sec)} (${formatPace(pace)})`;
    }
  }

  if (garminVdot === null) return null;

  // 최근 4주 가민 기록 평균 주간 거리
  const cutoff28 = addDaysToDateKey(today, -27);
  const last28 = recent.filter((log) => log.date >= cutoff28);
  const recentWeeklyKm =
    last28.length > 0
      ? Math.round((last28.reduce((sum, log) => sum + log.km, 0) / 4) * 10) / 10
      : null;

  const result = buildVdotResultFromVdot(garminVdot);
  const zoneMap = new Map<string, (typeof result.zones)[number]>(
    result.zones.map((z) => [String(z.key), z]),
  );
  const paceRange = (key: string) => {
    const z = zoneMap.get(key);
    if (!z) return "";
    return `${formatPace(z.fastSecPerKm)} ~ ${formatPace(z.slowSecPerKm)}`;
  };
  const weeklyTips: string[] = [
    `이지런(E): 주 3~4회 · ${paceRange("E")} — 주간 거리의 약 70~75%, 대화 가능한 강도`,
    `템포/역치(T): 주 1회 · ${paceRange("T")} — 20~30분 지속주 또는 1km × 4~6세트`,
    `인터벌(I): 주 1회 · ${paceRange("I")} — 3~5분 × 4~6세트 (회복 조깅 2~3분)`,
    `주말 롱런: ${paceRange("E")} 수준으로 60~90분 (마라톤 준비 시 90~120분)`,
  ];
  if (recentWeeklyKm !== null && recentWeeklyKm > 0) {
    weeklyTips.push(`최근 4주 가민 평균 주 ${recentWeeklyKm}km — 무리 없이 주 5~10%씩 늘려 가세요.`);
  }

  return {
    vdot: result.vdot,
    vdotLabel: result.vdotLabel,
    level: result.level,
    levelHint: result.levelHint,
    source: "garmin",
    sourceDetail: `최근 90일 가민 야외 러닝 ${recent.length}회 분석 기준 · ${garminDetail ?? ""}`,
    garminVdot: Number(garminVdot.toFixed(1)),
    garminDetail,
    analyzedRuns: recent.length,
    recentWeeklyKm,
    weeklyTips,
    zones: result.zones.map((z) => ({
      key: z.key,
      name: z.name,
      purpose: z.purpose,
      detail: z.detail,
      fastPace: formatPace(z.fastSecPerKm),
      slowPace: formatPace(z.slowSecPerKm),
    })),
    predictions: result.predictions.map((p) => ({
      key: p.key,
      label: p.label,
      time: formatRaceTime(p.seconds),
      pace: formatPace(p.paceSecPerKm),
    })),
  };
}
