/**
 * 크루허브 공식기록 개인 랭킹 — 클라이언트·서버 공용 순수 헬퍼
 *  · 종목(Full · Half · 10K · 5K) · 연령대(10대~50대 이상) · 기록 시간 파싱/표시
 *  · 생년월일 앞 6자리(YYMMDD) + 주민등록번호 뒷자리 1자리(성별)로 KST 기준 만 나이를 계산한다.
 */

export type OfficialDistanceId = "full" | "half" | "10k" | "5k";

export const OFFICIAL_DISTANCES: ReadonlyArray<{
  id: OfficialDistanceId;
  label: string;
  name: string;
  km: number;
  /** 세계 최고 기록보다 빠른 비현실적 기록을 거르는 하한(초) */
  minPlausibleSeconds: number;
}> = [
  { id: "full", label: "Full", name: "풀코스", km: 42.195, minPlausibleSeconds: 7200 }, // 2:00:00
  { id: "half", label: "Half", name: "하프", km: 21.0975, minPlausibleSeconds: 3450 }, // 57:30
  { id: "10k", label: "10K", name: "10K", km: 10, minPlausibleSeconds: 1560 }, // 26:00
  { id: "5k", label: "5K", name: "5K", km: 5, minPlausibleSeconds: 750 }, // 12:30
];

export function isOfficialDistance(value: unknown): value is OfficialDistanceId {
  return value === "full" || value === "half" || value === "10k" || value === "5k";
}

export function normalizeOfficialDistance(value: unknown): OfficialDistanceId {
  const raw = String(value ?? "").trim().toLowerCase();
  if (raw === "half" || raw === "하프" || raw === "21k") return "half";
  if (raw === "10k" || raw === "10km") return "10k";
  if (raw === "5k" || raw === "5km") return "5k";
  return "full";
}

export function officialDistanceLabel(value: string | null | undefined): string {
  return OFFICIAL_DISTANCES.find((d) => d.id === value)?.label ?? String(value ?? "");
}

export function officialDistanceName(value: string | null | undefined): string {
  return OFFICIAL_DISTANCES.find((d) => d.id === value)?.name ?? String(value ?? "");
}

export type AgeGroupId = "10s" | "20s" | "30s" | "40s" | "50plus" | "under10";

export const AGE_GROUP_TABS: ReadonlyArray<{ id: "all" | Exclude<AgeGroupId, "under10">; label: string }> = [
  { id: "all", label: "전체" },
  { id: "10s", label: "10대" },
  { id: "20s", label: "20대" },
  { id: "30s", label: "30대" },
  { id: "40s", label: "40대" },
  { id: "50plus", label: "50대 이상" },
];

export type AgeTabId = (typeof AGE_GROUP_TABS)[number]["id"];

export function normalizeAgeTab(value: unknown): AgeTabId {
  const raw = String(value ?? "").trim();
  if (raw === "10s" || raw === "10대") return "10s";
  if (raw === "20s" || raw === "20대") return "20s";
  if (raw === "30s" || raw === "30대") return "30s";
  if (raw === "40s" || raw === "40대") return "40s";
  if (raw === "50plus" || raw === "50대" || raw === "50대 이상") return "50plus";
  return "all";
}

export function ageGroupLabel(id: string | null | undefined): string {
  switch (id) {
    case "10s":
      return "10대";
    case "20s":
      return "20대";
    case "30s":
      return "30대";
    case "40s":
      return "40대";
    case "50plus":
      return "50대 이상";
    case "under10":
      return "10세 미만";
    default:
      return "미입력";
  }
}

function validYmd(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const check = new Date(y, m - 1, d);
  return check.getFullYear() === y && check.getMonth() === m - 1 && check.getDate() === d;
}

/**
 * 생년월일 앞 6자리 + 성별 1자리(1~4)로 만 나이를 계산한다(기준일: KST 날짜 키 YYYY-MM-DD).
 *  · 1·2 → 1900년대, 3·4 → 2000년대. 성별 값이 없으면 현재 연도 기준으로 세기를 추정한다.
 */
export function calcAgeFromBirth(
  birthDate6: string | null | undefined,
  genderDigit: string | null | undefined,
  todayKey: string,
): number | null {
  const b = String(birthDate6 ?? "").trim();
  if (!/^\d{6}$/.test(b)) return null;
  const [ty, tm, td] = todayKey.slice(0, 10).split("-").map(Number);
  if (!ty || !tm || !td) return null;
  const yy = Number(b.slice(0, 2));
  const bm = Number(b.slice(2, 4));
  const bd = Number(b.slice(4, 6));
  const g = String(genderDigit ?? "").trim();
  let century: number;
  if (g === "1" || g === "2") century = 1900;
  else if (g === "3" || g === "4") century = 2000;
  else century = yy <= ty % 100 ? 2000 : 1900;
  const by = century + yy;
  if (!validYmd(by, bm, bd)) return null;
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  if (age < 0 || age > 120) return null;
  return age;
}

export function ageGroupOfBirth(
  birthDate6: string | null | undefined,
  genderDigit: string | null | undefined,
  todayKey: string,
): { id: AgeGroupId | null; label: string; age: number } | null {
  const age = calcAgeFromBirth(birthDate6, genderDigit, todayKey);
  if (age === null) return null;
  let id: AgeGroupId;
  if (age < 10) id = "under10";
  else if (age < 20) id = "10s";
  else if (age < 30) id = "20s";
  else if (age < 40) id = "30s";
  else if (age < 50) id = "40s";
  else id = "50plus";
  return { id, label: ageGroupLabel(id), age };
}

/** 기록 시간(초) → "2:34:56" (1시간 미만은 "38:12") */
export function formatRecordTime(seconds: number | string | null | undefined): string {
  const total = Math.round(Number(seconds ?? 0));
  if (!Number.isFinite(total) || total <= 0) return "-";
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${ss}`;
  return `${m}:${ss}`;
}

/**
 * 기록 시간 문자열 파싱 — "2:34:56" / "2:34:56.4" / "38:12" / "38:12.3"
 *  · 콜론 2개(h:m:s) 또는 1개(m:s) 형식만 허용. 유효하지 않으면 null.
 */
export function parseRecordTime(input: unknown): number | null {
  const raw = String(input ?? "").trim().replace(/\s+/g, "");
  if (!raw) return null;
  if (!/^\d{1,2}(:\d{1,2}){1,2}(\.\d{1,2})?$/.test(raw)) return null;
  const parts = raw.split(":");
  let h = 0;
  let m = 0;
  let sPart = "";
  if (parts.length === 3) {
    h = Number(parts[0]);
    m = Number(parts[1]);
    sPart = parts[2];
  } else {
    m = Number(parts[0]);
    sPart = parts[1];
  }
  const s = Number(sPart);
  if (!Number.isFinite(h) || !Number.isFinite(m) || !Number.isFinite(s)) return null;
  const secInt = Math.floor(s);
  if (secInt < 0 || secInt > 59) return null;
  if (parts.length === 3 && (m < 0 || m > 59)) return null;
  if (parts.length === 2 && (m < 0 || m > 599)) return null;
  if (h < 0 || h > 23) return null;
  const total = h * 3600 + m * 60 + s;
  return total > 0 ? Math.round(total * 10) / 10 : null;
}

export function recordPlausibilityError(distance: OfficialDistanceId, seconds: number): string | null {
  const meta = OFFICIAL_DISTANCES.find((d) => d.id === distance);
  if (!meta) return "종목을 선택해 주세요.";
  if (seconds < meta.minPlausibleSeconds) {
    return `${meta.label} ${formatRecordTime(meta.minPlausibleSeconds)} 보다 빠른 기록은 입력할 수 없습니다. 기록을 다시 확인해 주세요.`;
  }
  if (seconds > 86400) return "24시간을 넘는 기록은 입력할 수 없습니다.";
  return null;
}

/** 평균 페이스(초/km) — 참고 표시용 */
export function recordPaceSeconds(distance: OfficialDistanceId, seconds: number): number | null {
  const meta = OFFICIAL_DISTANCES.find((d) => d.id === distance);
  if (!meta || !seconds) return null;
  return seconds / meta.km;
}

export function formatPace(secondsPerKm: number | null | undefined): string {
  if (!secondsPerKm || !Number.isFinite(secondsPerKm)) return "-";
  const total = Math.round(secondsPerKm);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}'${String(s).padStart(2, "0")}"`;
}
