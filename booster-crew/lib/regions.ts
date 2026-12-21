/** 크루허브 활동 지역 — 1단계 시/도(17) · 2단계 시/군/구 전체 매핑 · 3단계 메인 활동 장소(수기) */

export type Province = {
  name: string;
  cities: string[];
};

export const PROVINCES: Province[] = [
  {
    name: "서울특별시",
    cities: [
      "종로구", "중구", "용산구", "성동구", "광진구", "동대문구", "중랑구", "성북구", "강북구", "도봉구",
      "노원구", "은평구", "서대문구", "마포구", "양천구", "강서구", "구로구", "금천구", "영등포구", "동작구",
      "관악구", "서초구", "강남구", "송파구", "강동구",
    ],
  },
  {
    name: "부산광역시",
    cities: [
      "중구", "서구", "동구", "영도구", "부산진구", "동래구", "남구", "북구", "해운대구", "사하구",
      "금정구", "강서구", "연제구", "수영구", "사상구", "기장군",
    ],
  },
  {
    name: "대구광역시",
    cities: ["중구", "동구", "서구", "남구", "북구", "수성구", "달서구", "달성군", "군위군"],
  },
  {
    name: "인천광역시",
    cities: [
      "중구", "동구", "미추홀구", "연수구", "남동구", "부평구", "계양구", "서구", "강화군", "옹진군",
    ],
  },
  {
    name: "광주광역시",
    cities: ["동구", "서구", "남구", "북구", "광산구"],
  },
  {
    name: "대전광역시",
    cities: ["동구", "중구", "서구", "유성구", "대덕구"],
  },
  {
    name: "울산광역시",
    cities: ["중구", "남구", "동구", "북구", "울주군"],
  },
  {
    name: "세종특별자치시",
    cities: ["세종특별자치시"],
  },
  {
    name: "경기도",
    cities: [
      "수원시", "성남시", "의정부시", "안양시", "부천시", "광명시", "평택시", "동두천시", "안산시", "고양시",
      "과천시", "구리시", "남양주시", "오산시", "시흥시", "군포시", "의왕시", "하남시", "용인시", "파주시",
      "이천시", "안성시", "김포시", "화성시", "광주시", "양주시", "포천시", "여주시", "연천군", "가평군",
      "양평군",
    ],
  },
  {
    name: "강원특별자치도",
    cities: [
      "춘천시", "원주시", "강릉시", "동해시", "태백시", "속초시", "삼척시", "홍천군", "횡성군", "영월군",
      "평창군", "정선군", "철원군", "화천군", "양구군", "인제군", "고성군", "양양군",
    ],
  },
  {
    name: "충청북도",
    cities: [
      "청주시", "충주시", "제천시", "보은군", "옥천군", "영동군", "증평군", "진천군", "괴산군", "음성군",
      "단양군",
    ],
  },
  {
    name: "충청남도",
    cities: [
      "천안시", "공주시", "보령시", "아산시", "서산시", "논산시", "계룡시", "당진시", "금산군", "부여군",
      "서천군", "청양군", "홍성군", "예산군", "태안군",
    ],
  },
  {
    name: "전북특별자치도",
    cities: [
      "전주시", "군산시", "익산시", "정읍시", "남원시", "김제시", "완주군", "진안군", "무주군", "장수군",
      "임실군", "순창군", "고창군", "부안군",
    ],
  },
  {
    name: "전라남도",
    cities: [
      "목포시", "여수시", "순천시", "나주시", "광양시", "담양군", "곡성군", "구례군", "고흥군", "보성군",
      "화순군", "장흥군", "강진군", "해남군", "영암군", "무안군", "함평군", "영광군", "장성군", "완도군",
      "진도군", "신안군",
    ],
  },
  {
    name: "경상북도",
    cities: [
      "포항시", "경주시", "김천시", "안동시", "구미시", "영주시", "영천시", "상주시", "문경시", "경산시",
      "의성군", "청송군", "영양군", "영덕군", "청도군", "고령군", "성주군", "칠곡군", "예천군", "봉화군",
      "울진군", "울릉군",
    ],
  },
  {
    name: "경상남도",
    cities: [
      "창원시", "진주시", "통영시", "사천시", "김해시", "밀양시", "거제시", "양산시", "의령군", "함안군",
      "창녕군", "고성군", "남해군", "하동군", "산청군", "함양군", "거창군", "합천군",
    ],
  },
  {
    name: "제주특별자치도",
    cities: ["제주시", "서귀포시"],
  },
];

export const PROVINCE_NAMES: string[] = PROVINCES.map((p) => p.name);

/** 예전 짧은 지역 코드 → 17개 시/도 전체 이름 */
const LEGACY_REGION_MAP: Record<string, string> = {
  서울: "서울특별시",
  경기: "경기도",
  인천: "인천광역시",
  부산: "부산광역시",
  대구: "대구광역시",
  대전: "대전광역시",
  광주: "광주광역시",
  울산: "울산광역시",
  세종: "세종특별자치시",
  강원: "강원특별자치도",
  충북: "충청북도",
  충남: "충청남도",
  전북: "전북특별자치도",
  전남: "전라남도",
  경북: "경상북도",
  경남: "경상남도",
  제주: "제주특별자치도",
};

export function isValidProvince(value: unknown): boolean {
  return PROVINCE_NAMES.includes(String(value ?? "").trim());
}

export function citiesOfProvince(province: string | null | undefined): string[] {
  const found = PROVINCES.find((p) => p.name === String(province ?? "").trim());
  return found ? found.cities : [];
}

export function isValidProvinceCity(province: unknown, city: unknown): boolean {
  const p = String(province ?? "").trim();
  const c = String(city ?? "").trim();
  if (!p || !c) return false;
  return citiesOfProvince(p).includes(c);
}

/** 알 수 없는 값은 '서울특별시'로 보정 (표시용) */
export function normalizeProvince(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (PROVINCE_NAMES.includes(raw)) return raw;
  const legacy = LEGACY_REGION_MAP[raw];
  if (legacy) return legacy;
  return PROVINCE_NAMES[0];
}

/** 표시용 지역 문자열 — "경기도 오산시" (시/군/구가 없으면 시/도만) */
export function regionLabel(region: string | null | undefined, regionCity?: string | null): string {
  const province = normalizeProvince(region);
  const city = String(regionCity ?? "").trim();
  return city ? `${province} ${city}` : province;
}

/** 크루 활동 지역 1건 (대표 또는 추가) */
export type CrewRegionEntry = {
  region: string;
  regionCity: string | null;
  mainSpot: string | null;
};

/** 대표 1개 + 추가 활동 지역 최대 4개 = 총 5개까지 */
export const MAX_EXTRA_REGIONS = 4;

/** crews.extra_regions(JSONB/JSON 문자열)를 안전하게 정규화 */
export function normalizeExtraRegions(value: unknown): CrewRegionEntry[] {
  let raw: unknown = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  const out: CrewRegionEntry[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (out.length >= MAX_EXTRA_REGIONS) break;
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const province = normalizeProvince(rec.region);
    if (!isValidProvince(rec.region)) continue;
    const cityRaw = String(rec.regionCity ?? "").trim();
    const city = cityRaw && isValidProvinceCity(province, cityRaw) ? cityRaw : null;
    const spotRaw = String(rec.mainSpot ?? "").trim().slice(0, 60);
    const spot = spotRaw || null;
    const key = `${province}|${city ?? ""}|${spot ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ region: province, regionCity: city, mainSpot: spot });
  }
  return out;
}

/** 대표 활동 지역 + 추가 활동 지역을 합친 전체 목록 (중복 제거) */
export function crewRegionEntries(crew: {
  region?: unknown;
  region_city?: string | null;
  main_spot?: string | null;
  extra_regions?: unknown;
}): CrewRegionEntry[] {
  const primaryRegion = normalizeProvince(crew.region);
  const primaryCityRaw = String(crew.region_city ?? "").trim();
  const primaryCity = primaryCityRaw && isValidProvinceCity(primaryRegion, primaryCityRaw) ? primaryCityRaw : null;
  const primarySpot = String(crew.main_spot ?? "").trim().slice(0, 60) || null;
  const entries: CrewRegionEntry[] = [
    { region: primaryRegion, regionCity: primaryCity, mainSpot: primarySpot },
  ];
  const seen = new Set<string>([`${primaryRegion}|${primaryCity ?? ""}`]);
  for (const extra of normalizeExtraRegions(crew.extra_regions)) {
    const key = `${extra.region}|${extra.regionCity ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push(extra);
    if (entries.length >= MAX_EXTRA_REGIONS + 1) break;
  }
  return entries;
}

/** 표시용 — "경기도 오산시 · 오산종합운동장" */
export function regionEntryLabel(entry: CrewRegionEntry): string {
  const base = regionLabel(entry.region, entry.regionCity);
  return entry.mainSpot ? `${base} · ${entry.mainSpot}` : base;
}

/** 크루가 해당 시/도(대표 또는 추가 활동 지역)에 속하는지 */
export function crewHasProvince(
  crew: { region?: unknown; region_city?: string | null; main_spot?: string | null; extra_regions?: unknown },
  province: string,
): boolean {
  return crewRegionEntries(crew).some((e) => e.region === province);
}
