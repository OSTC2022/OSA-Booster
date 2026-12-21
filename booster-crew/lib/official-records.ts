/**
 * 크루허브 공식기록 개인 랭킹 — 클라이언트·서버 공용 순수 헬퍼
 *  · 종목(Full · Half · 10K · 5K) · 연령대(10대~50대 이상) · 성별 · 지역 · 기록 시간 파싱/표시
 *  · 생년월일 앞 6자리(YYMMDD) + 주민등록번호 뒷자리 1자리(성별)로 KST 기준 만 나이를 계산한다.
 */

import { PROVINCE_NAMES } from "@/lib/regions";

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

/* ── 성별 필터 ──────────────────────────────────────────────
 * 주민등록번호 뒷자리 1자리(gender_digit): 1·3 남성 / 2·4 여성 */
export type GenderTabId = "all" | "male" | "female";
export type MemberGender = "male" | "female";

export const GENDER_TABS: ReadonlyArray<{ id: GenderTabId; label: string }> = [
  { id: "all", label: "전체" },
  { id: "male", label: "남성" },
  { id: "female", label: "여성" },
];

export function normalizeGenderTab(value: unknown): GenderTabId {
  const raw = String(value ?? "").trim().toLowerCase();
  if (raw === "male" || raw === "m" || raw === "남성" || raw === "남") return "male";
  if (raw === "female" || raw === "f" || raw === "여성" || raw === "여") return "female";
  return "all";
}

export function genderTabLabel(id: string | null | undefined): string {
  return id === "male" ? "남성" : id === "female" ? "여성" : "전체";
}

export function genderFromDigit(genderDigit: string | null | undefined): MemberGender | null {
  const g = String(genderDigit ?? "").trim();
  if (g === "1" || g === "3") return "male";
  if (g === "2" || g === "4") return "female";
  return null;
}

/* ── 지역(활동 지역 시/도) 필터 ─────────────────────────────────
 * 소속 크루의 대표 활동 지역 + 추가 활동 지역 기준 */
export const PROVINCE_SHORT_LABELS: Record<string, string> = {
  서울특별시: "서울",
  부산광역시: "부산",
  대구광역시: "대구",
  인천광역시: "인천",
  광주광역시: "광주",
  대전광역시: "대전",
  울산광역시: "울산",
  세종특별자치시: "세종",
  경기도: "경기",
  강원특별자치도: "강원",
  충청북도: "충북",
  충청남도: "충남",
  전북특별자치도: "전북",
  전라남도: "전남",
  경상북도: "경북",
  경상남도: "경남",
  제주특별자치도: "제주",
};

export function provinceShortLabel(province: string | null | undefined): string {
  const name = String(province ?? "").trim();
  return PROVINCE_SHORT_LABELS[name] ?? name.replace(/(특별자치시|특별자치도|특별시|광역시|도)$/, "");
}

/** 지역 필터 값 정규화 — "all" 또는 17개 시/도 전체 이름(짧은 이름도 허용: "경기" → "경기도") */
export const REGION_FILTER_ALL = "all";

export function normalizeRegionFilter(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (!raw || raw === "all" || raw === "전체") return REGION_FILTER_ALL;
  if (PROVINCE_NAMES.includes(raw)) return raw;
  const byShort = PROVINCE_NAMES.find((name) => provinceShortLabel(name) === raw);
  return byShort ?? REGION_FILTER_ALL;
}

export const REGION_FILTER_OPTIONS: ReadonlyArray<{ id: string; label: string }> = [
  ...PROVINCE_NAMES.map((name) => ({ id: name, label: provinceShortLabel(name) })),
];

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