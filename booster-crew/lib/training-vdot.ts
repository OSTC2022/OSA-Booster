import { formatDuration } from "@/lib/format";
import { formatShortDate } from "@/lib/kst";
import {
  RACE_DISTANCES,
  WORLD_RECORD_FLOOR_SEC,
  buildVdotResultFromVdot,
  formatPace,
  formatRaceTime,
  vdotFromRace,
  type RaceDistanceKey,
} from "@/lib/vdot";

export type VdotTrainingSummary = {
  vdot: number;
  vdotLabel: string;
  level: string;
  levelHint: string;
  source: "garmin" | "pb";
  sourceDetail: string;
  garminVdot: number | null;
  garminDetail: string | null;
  pbVdot: number | null;
  pbDetail: string | null;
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

export type MemberPbInput = {
  pb5k?: string | null;
  pb10k?: string | null;
  pbHalf?: string | null;
  pbFull?: string | null;
};

/** "14:20" / "1:05:00" / "2:18:00" / "1시간 5분 30초" → 초 */
export function parsePbTimeToSeconds(raw: string | null | undefined): number | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  const colon = text.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/);
  if (colon) {
    const a = Number(colon[1]);
    const b = Number(colon[2]);
    const c = colon[3] !== undefined ? Number(colon[3]) : null;
    if (c !== null) return a * 3600 + b * 60 + c;
    return a * 60 + b;
  }
  const kor = text.match(/(?:(\d{1,2})\s*시간)?\s*(?:(\d{1,2})\s*분)?\s*(?:(\d{1,2})\s*초)?/);
  if (kor && (kor[1] || kor[2] || kor[3])) {
    const h = Number(kor[1] ?? 0);
    const m = Number(kor[2] ?? 0);
    const s = Number(kor[3] ?? 0);
    if (h || m || s) return h * 3600 + m * 60 + s;
  }
  return null;
}

const PB_ENTRIES: Array<{ key: RaceDistanceKey; field: keyof MemberPbInput; label: string }> = [
  { key: "5k", field: "pb5k", label: "5K PB" },
  { key: "10k", field: "pb10k", label: "10K PB" },
  { key: "half", field: "pbHalf", label: "하프 PB" },
  { key: "full", field: "pbFull", label: "풀코스 PB" },
];

/**
 * 가민 최근 기록 + 개인 PB 로부터 VDOT 자동 산정 → E·M·T·I·R 훈련 페이스 구성
 * · 최근 가민 기록(최근 90일, 5km 이상 우선, 없으면 3km 이상) 중 가장 좋은 기록을 우선 사용
 * · 가민 기록이 없으면 PB(5K/10K/하프/풀) 중 가장 높은 VDOT를 사용
 */
export function computeVdotTrainingSummary(input: {
  pbs: MemberPbInput;
  garminLogs: GarminTrainingLog[];
}): VdotTrainingSummary | null {
  // 1) PB 기반 VDOT
  let pbVdot: number | null = null;
  let pbDetail: string | null = null;
  for (const entry of PB_ENTRIES) {
    const seconds = parsePbTimeToSeconds(input.pbs[entry.field]);
    if (!seconds) continue;
    const floor = WORLD_RECORD_FLOOR_SEC[entry.key];
    if (seconds < floor || seconds > 12 * 3600) continue;
    const vdot = vdotFromRace(RACE_DISTANCES[entry.key].meters, seconds);
    if (!Number.isFinite(vdot) || vdot <= 0) continue;
    if (pbVdot === null || vdot > pbVdot) {
      pbVdot = vdot;
      pbDetail = `${entry.label} ${(input.pbs[entry.field] ?? "").trim()}`;
    }
  }

  // 2) 가민 기록 기반 VDOT — 연동 전·후 구분 없이 과거·최근 운동 데이터를 모두 분석
  const recent = input.garminLogs
    .map((log) => ({
      date: String(log.activity_date ?? "").slice(0, 10),
      km: Number(log.distance_km ?? 0),
      sec: Number(log.duration_seconds ?? 0),
    }))
    .filter((log) => log.km > 0 && log.sec > 0);
  const pool5 = recent.filter((log) => log.km >= 5);
  const pool3 = recent.filter((log) => log.km >= 3);
  const pool = pool5.length > 0 ? pool5 : pool3.length > 0 ? pool3 : [];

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

  // 최근 4주 가민 기록 평균 주간 거리
  const cutoff28 = new Date(Date.now() - 28 * 86_400_000).toISOString().slice(0, 10);
  const last28 = recent.filter((log) => log.date >= cutoff28);
  const recentWeeklyKm =
    last28.length > 0
      ? Math.round((last28.reduce((sum, log) => sum + log.km, 0) / 4) * 10) / 10
      : null;

  if (garminVdot === null && pbVdot === null) return null;

  const source: "garmin" | "pb" = garminVdot !== null ? "garmin" : "pb";
  const vdot = source === "garmin" ? (garminVdot as number) : (pbVdot as number);
  const result = buildVdotResultFromVdot(vdot);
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
    weeklyTips.push(
      `최근 4주 가민 평균 주 ${recentWeeklyKm}km — 무리 없이 주 5~10%씩 늘려 가세요.`,
    );
  }

  return {
    vdot: result.vdot,
    vdotLabel: result.vdotLabel,
    level: result.level,
    levelHint: result.levelHint,
    source,
    sourceDetail:
      source === "garmin"
        ? `과거·최근 가민 기록 ${recent.length}회 분석 기준 · ${garminDetail ?? ""}`
        : `개인 PB 기준 · ${pbDetail ?? ""}`,
    garminVdot: garminVdot !== null ? Number(garminVdot.toFixed(1)) : null,
    garminDetail,
    pbVdot: pbVdot !== null ? Number(pbVdot.toFixed(1)) : null,
    pbDetail,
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
