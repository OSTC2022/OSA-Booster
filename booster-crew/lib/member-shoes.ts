/**
 * 크루원 「👟 내 신발장」 — 러닝화 로테이션 · 수명 게이지 · 오픈 데이터 카탈로그 검색 (순수 로직)
 *
 *  · 이 파일은 서버(API·SSR)와 클라이언트(신발장 UI) 양쪽에서 함께 쓴다.
 *  · 누적 마일리지 = initial_km + 연결된 crew_mileage_logs.distance_km 합계
 *      (개인 마일리지 원거리 100% — credited_km·season_counted_km·시즌 룰/상한은 절대 쓰지 않는다)
 *  · 스펙 카탈로그: ShoeGeometry(2026-12-19) + Drop & Stack(2026-12-14) 병합, CC BY 4.0
 *      → public/data/running-shoes-catalog.json (SDK 없이 fetch('/data/running-shoes-catalog.json'))
 */

export type ShoeCategory = "road-race" | "road-tempo" | "road-daily" | "road-max-cushion" | "trail" | "other";

export type ShoeWear = "ok" | "soon" | "replace";

export type ShoeStatus = "active" | "retired";

export const SHOE_CATALOG_URL = "/data/running-shoes-catalog.json";

export const SHOE_CATALOG_ATTRIBUTION = "스펙 데이터: ShoeGeometry · Drop & Stack (CC BY 4.0)";

export const SHOE_ATTRIBUTION_LINKS = [
  { name: "ShoeGeometry", url: "https://shoegeometry.com/data" },
  { name: "Drop & Stack", url: "https://dropandstack.com/data/running-shoe-specs/" },
];

/** 카테고리별 적정 수명(km) — 사용자가 언제든 직접 수정 가능 */
export const SHOE_TARGET_KM_BY_CATEGORY: Record<ShoeCategory, number> = {
  "road-race": 400,
  "road-tempo": 500,
  trail: 600,
  "road-daily": 700,
  "road-max-cushion": 700,
  other: 600,
};

export const SHOE_MANUAL_DEFAULT_KM = 600;

export const SHOE_CATEGORIES: { id: ShoeCategory; label: string; hint: string }[] = [
  { id: "road-race", label: "레이싱화", hint: "카본 레이스 · 400km" },
  { id: "road-tempo", label: "템포·스피드화", hint: "500km (카본 400km)" },
  { id: "road-daily", label: "데일리 트레이너", hint: "700km" },
  { id: "road-max-cushion", label: "맥스 쿠션", hint: "700km" },
  { id: "trail", label: "트레일화", hint: "600km" },
  { id: "other", label: "기타 / 직접 입력", hint: "600km" },
];

export const SHOE_CATEGORY_LABELS: Record<ShoeCategory, string> = {
  "road-race": "레이싱화",
  "road-tempo": "템포·스피드화",
  "road-daily": "데일리 트레이너",
  "road-max-cushion": "맥스 쿠션",
  trail: "트레일화",
  other: "기타",
};

export type ShoePlate =
  | "carbon"
  | "carbon_composite"
  | "pebax"
  | "nylon"
  | "tpu"
  | "rock_plate"
  | "glass_fiber"
  | "other";

export const CARBON_PLATE_VALUES: ShoePlate[] = ["carbon", "carbon_composite", "pebax"];

export const SHOE_PLATE_LABELS: Record<ShoePlate, string> = {
  carbon: "카본",
  carbon_composite: "카본",
  pebax: "페박스",
  nylon: "나일론",
  tpu: "TPU",
  rock_plate: "록 플레이트",
  glass_fiber: "글라스 로드",
  other: "플레이트",
};

/** 신발 추가·수정 모달의 플레이트 선택지 */
export const SHOE_PLATE_OPTIONS: { id: ShoePlate | ""; label: string }[] = [
  { id: "", label: "없음" },
  { id: "carbon", label: "카본" },
  { id: "carbon_composite", label: "카본 컴포지트" },
  { id: "pebax", label: "페박스" },
  { id: "nylon", label: "나일론" },
  { id: "tpu", label: "TPU" },
  { id: "rock_plate", label: "록 플레이트" },
  { id: "glass_fiber", label: "글라스파이버 로드" },
  { id: "other", label: "기타" },
];

/** 게이지 색 구간 — 0~79% 블루 / 80~99% 앰버(교체 준비) / 100%+ 레드(교체 권장) */
export const SHOE_SOON_RATIO = 0.8;
export const SHOE_REPLACE_RATIO = 1;

export function isShoeCategory(value: unknown): value is ShoeCategory {
  return typeof value === "string" && value in SHOE_TARGET_KM_BY_CATEGORY;
}

export function isShoePlate(value: unknown): value is ShoePlate {
  return typeof value === "string" && value in SHOE_PLATE_LABELS;
}

export function isCarbonPlate(plate: string | null | undefined): boolean {
  return Boolean(plate && (CARBON_PLATE_VALUES as string[]).includes(plate));
}

/**
 * 카테고리·플레이트 기준 적정 수명(km) 자동 지정
 *  · trail → 600
 *  · road-race(레이싱화) → 400
 *  · road-tempo: 카본 계열 플레이트 → 400, 아니면 500
 *  · road-daily / road-max-cushion → 700
 *  · 기타/수동 입력 → 600
 */
export function recommendedShoeTargetKm(category: string | null | undefined, plate?: string | null): number {
  const cat: ShoeCategory = isShoeCategory(category) ? category : "other";
  if (cat === "trail") return SHOE_TARGET_KM_BY_CATEGORY.trail;
  if (cat === "road-race") return SHOE_TARGET_KM_BY_CATEGORY["road-race"];
  if (cat === "road-tempo") return isCarbonPlate(plate) ? 400 : SHOE_TARGET_KM_BY_CATEGORY["road-tempo"];
  if (cat === "road-daily" || cat === "road-max-cushion") return SHOE_TARGET_KM_BY_CATEGORY[cat];
  return SHOE_MANUAL_DEFAULT_KM;
}

/** 0~79% ok(블루) · 80~99% soon(앰버) · 100%+ replace(레드) */
export function shoeWear(totalKm: number, targetKm: number): ShoeWear {
  const total = Number(totalKm);
  const target = Number(targetKm);
  if (!Number.isFinite(total) || !Number.isFinite(target) || target <= 0) return "ok";
  const ratio = total / target;
  if (ratio >= SHOE_REPLACE_RATIO) return "replace";
  if (ratio >= SHOE_SOON_RATIO) return "soon";
  return "ok";
}

export function shoeWearLabel(wear: ShoeWear): string {
  if (wear === "replace") return "교체 권장";
  if (wear === "soon") return "교체 준비";
  return "사용 중";
}

/** 게이지 퍼센트(정수) — 100 초과 가능(예: 114%) */
export function shoePercent(totalKm: number, targetKm: number): number {
  const total = Number(totalKm);
  const target = Number(targetKm);
  if (!Number.isFinite(total) || !Number.isFinite(target) || target <= 0 || total <= 0) return 0;
  return Math.round((total / target) * 100);
}

/** 게이지 바 채움 폭(%) — 0~100 으로 잘라 시각적으로만 사용 */
export function shoeBarWidthPct(totalKm: number, targetKm: number): number {
  const pct = shoePercent(totalKm, targetKm);
  return Math.max(0, Math.min(100, pct));
}

export function roundKm(value: number, digits = 2): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const pow = 10 ** digits;
  return Math.round(n * pow) / pow;
}

/** "320.4" 형태 — 소수 1자리 고정 */
export function formatShoeKm(km: number): string {
  const n = Number(km);
  if (!Number.isFinite(n)) return "0.0";
  return (Math.round(n * 10) / 10).toFixed(1);
}

/** 적정 수명 표시 — 정수면 정수, 소수면 소수 1자리 */
export function formatShoeTargetKm(km: number): string {
  const n = Number(km);
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** 게이지 텍스트: "320.4 / 700 km (46%)" */
export function formatShoeGauge(totalKm: number, targetKm: number): string {
  return `${formatShoeKm(totalKm)} / ${formatShoeTargetKm(targetKm)} km (${shoePercent(totalKm, targetKm)}%)`;
}

export type ShoeSpecLike = {
  brand?: string | null;
  model?: string | null;
  version?: string | null;
  nickname?: string | null;
  weightG?: number | null;
  dropMm?: number | null;
  stackHeelMm?: number | null;
  stackForefootMm?: number | null;
  plate?: string | null;
  foam?: string | null;
  category?: string | null;
};

function numText(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** 스펙 칩: ["204g", "8mm", "40/32mm", "카본"] — 값이 있는 것만 */
export function formatShoeSpecChips(shoe: ShoeSpecLike): string[] {
  const chips: string[] = [];
  const weight = numText(shoe.weightG);
  if (weight !== null) chips.push(`${weight}g`);
  const drop = numText(shoe.dropMm);
  if (drop !== null) chips.push(`${drop}mm`);
  const heel = numText(shoe.stackHeelMm);
  const fore = numText(shoe.stackForefootMm);
  if (heel !== null && fore !== null) chips.push(`${heel}/${fore}mm`);
  else if (heel !== null) chips.push(`힐 ${heel}mm`);
  else if (fore !== null) chips.push(`포어 ${fore}mm`);
  if (shoe.plate && isShoePlate(shoe.plate)) chips.push(SHOE_PLATE_LABELS[shoe.plate]);
  return chips;
}

/** "Nike Vaporfly 4" — 브랜드·모델·버전 표시 이름 */
export function shoeFullName(shoe: Pick<ShoeSpecLike, "brand" | "model" | "version">): string {
  return [shoe.brand?.trim(), shoe.model?.trim(), shoe.version?.trim()].filter(Boolean).join(" ");
}

/** 목록에서 쓰는 짧은 이름 — 별칭이 있으면 "별칭 (Nike Vaporfly 4)" 대신 별칭을 대표로 */
export function shoeDisplayName(shoe: Pick<ShoeSpecLike, "brand" | "model" | "version" | "nickname">): string {
  const nick = shoe.nickname?.trim();
  if (nick) return nick;
  return shoeFullName(shoe) || shoe.model?.trim() || "이름 없는 신발";
}

// ─────────────────────────────────────────────────────────────
// 오픈 데이터 카탈로그 검색 (한글 브랜드·모델 별칭 포함)
// ─────────────────────────────────────────────────────────────

export type CatalogShoe = {
  id: string;
  brand: string;
  model: string;
  version: string | null;
  name: string;
  category: ShoeCategory | string;
  terrain: string;
  weightG: number | null;
  dropMm: number | null;
  stackHeelMm: number | null;
  stackForefootMm: number | null;
  plate: ShoePlate | string | null;
  foam: string | null;
  targetKm: number;
  year: number | null;
  status: string;
  sources: string[];
};

export type ShoeCatalogFile = {
  name?: string;
  version?: string;
  license?: string;
  attribution?: string;
  count?: number;
  shoes: CatalogShoe[];
};

/** 한글 브랜드명 → 영문 브랜드 키(소문자, 공백 제거) */
export const SHOE_BRAND_ALIASES: [string, string][] = [
  ["나이키", "nike"],
  ["아식스", "asics"],
  ["호카오네오네", "hoka"],
  ["호카", "hoka"],
  ["아디다스", "adidas"],
  ["아디제로", "adizero"],
  ["써코니", "saucony"],
  ["사코니", "saucony"],
  ["뉴발란스", "newbalance"],
  ["뉴발", "newbalance"],
  ["브룩스", "brooks"],
  ["푸마", "puma"],
  ["미즈노", "mizuno"],
  ["살로몬", "salomon"],
  ["알트라", "altra"],
  ["노스페이스", "thenorthface"],
  ["스케쳐스", "skechers"],
  ["리복", "reebok"],
  ["이노베이트", "inov8"],
  ["메렐", "merrell"],
  ["라스포르티바", "lasportiva"],
  ["스캇", "scott"],
  ["크래프트", "craft"],
  ["토포", "topoathletic"],
  ["노르다", "norda"],
  ["엔노멀", "nnormal"],
  ["아이스버그", "icebug"],
  ["마운트투코스트", "mounttocoast"],
  ["킵런", "kiprun"],
  ["키프런", "kiprun"],
  ["카일라스", "kailas"],
  ["아크테릭스", "arcteryx"],
  ["바쿠", "barku"],
  ["스카르파", "scarpa"],
  ["스피드랜드", "speedland"],
  ["브이제이", "vj"],
  ["온러닝", "on"],
  ["온", "on"],
];

/** 한글 모델명 별칭 → 영문 모델 조각 */
export const SHOE_MODEL_ALIASES: [string, string][] = [
  ["베이퍼플라이", "vaporfly"],
  ["알파플라이", "alphafly"],
  ["페가수스", "pegasus"],
  ["줌플라이", "zoom fly"],
  ["보메로", "vomero"],
  ["스트릭플라이", "streakfly"],
  ["스트럭처", "structure"],
  ["다운시프터", "downshifter"],
  ["윈플로", "winflo"],
  ["키거", "kiger"],
  ["와일드호스", "wildhorse"],
  ["제가마", "zegama"],
  ["울트라플라이", "ultrafly"],
  ["노바블라스트", "novablast"],
  ["슈퍼블라스트", "superblast"],
  ["소닉블라스트", "sonicblast"],
  ["메가블라스트", "megablast"],
  ["젤님버스", "gel nimbus"],
  ["님버스", "nimbus"],
  ["젤카야노", "gel kayano"],
  ["카야노", "kayano"],
  ["젤쿠무루스", "gel cumulus"],
  ["쿠무루스", "cumulus"],
  ["지티이천", "gt 2000"],
  ["메타스피드", "metaspeed"],
  ["매직스피드", "magic speed"],
  ["글라이드라이드", "glideride"],
  ["트라부코", "trabuco"],
  ["메타후지", "metafuji"],
  ["클리프턴", "clifton"],
  ["본디", "bondi"],
  ["마하", "mach"],
  ["스피드고트", "speedgoat"],
  ["챌린저", "challenger"],
  ["마파테", "mafate"],
  ["아라히", "arahi"],
  ["가비오타", "gaviota"],
  ["린콘", "rincon"],
  ["로켓엑스", "rocket x"],
  ["스카이워드", "skyward"],
  ["씨엘로", "cielo"],
  ["텍톤", "tecton"],
  ["토렌트", "torrent"],
  ["지날", "zinal"],
  ["아디제로", "adizero"],
  ["아디오스", "adios"],
  ["보스턴", "boston"],
  ["타쿠미센", "takumi sen"],
  ["에보", "evo sl"],
  ["수퍼노바", "supernova"],
  ["슈퍼노바", "supernova"],
  ["테렉스", "terrex"],
  ["아그라빅", "agravic"],
  ["고스트", "ghost"],
  ["글리세린", "glycerin"],
  ["아드레날린", "adrenaline"],
  ["카스카디아", "cascadia"],
  ["하이페리온", "hyperion"],
  ["런치", "launch"],
  ["비스트", "beast"],
  ["엔돌핀", "endorphin"],
  ["킨바라", "kinvara"],
  ["트라이엄프", "triumph"],
  ["라이드", "ride"],
  ["가이드", "guide"],
  ["페레그린", "peregrine"],
  ["허리케인", "hurricane"],
  ["엑소더스", "xodus"],
  ["코히전", "cohesion"],
  ["프로시온", "procyon"],
  ["패러마운트", "paramount"],
  ["프레시폼", "fresh foam"],
  ["퓨셀", "fuelcell"],
  ["퓨얼셀", "fuelcell"],
  ["레블", "rebel"],
  ["슈퍼컴프", "supercomp"],
  ["이에로", "hierro"],
  ["클라우드몬스터", "cloudmonster"],
  ["클라우드서퍼", "cloudsurfer"],
  ["클라우드플로우", "cloudflow"],
  ["클라우드붐", "cloudboom"],
  ["클라우드이클립스", "cloudeclipse"],
  ["클라우드러너", "cloudrunner"],
  ["클라우드울트라", "cloudultra"],
  ["데비에이트", "deviate"],
  ["니트로", "nitro"],
  ["벨로시티", "velocity"],
  ["포에버런", "foreverrun"],
  ["매그맥스", "magmax"],
  ["패스트알", "fast r"],
  ["보야지", "voyage"],
  ["웨이브라이더", "wave rider"],
  ["웨이브인스파이어", "wave inspire"],
  ["웨이브리벨리온", "wave rebellion"],
  ["리벨리온", "rebellion"],
  ["웨이브스카이", "wave sky"],
  ["네오비스타", "neo vista"],
  ["네오젠", "neo zen"],
  ["네오아세라", "neo accera"],
  ["하이퍼워프", "hyperwarp"],
  ["스피드크로스", "speedcross"],
  ["센스라이드", "sense ride"],
  ["에어로블레이즈", "aero blaze"],
  ["에어로글라이드", "aero glide"],
  ["펄서", "pulsar"],
  ["제네시스", "genesis"],
  ["울트라글라이드", "ultra glide"],
  ["론피크", "lone peak"],
  ["올림푸스", "olympus"],
  ["팀프", "timp"],
  ["팁프", "timp"],
  ["토린", "torin"],
  ["에스칼란테", "escalante"],
  ["슈페리어", "superior"],
  ["배니시", "vanish"],
  ["익스피리언스", "experience"],
  ["마운틴레이서", "mtn racer"],
  ["퍼슈잇", "pursuit"],
  ["울트라벤처", "ultraventure"],
  ["카디", "cadi"],
  ["키에라그", "kjerag"],
  ["토미르", "tomir"],
  ["엑스플로", "xplor"],
  ["어질리티피크", "agility peak"],
  ["프로디지오", "prodigio"],
  ["키나발루", "kinabalu"],
  ["엔두리스", "enduris"],
  ["벡티브", "vectiv"],
  ["라이트스피드", "lightspeed"],
  ["플로우", "flow"],
];

function compact(text: string): string {
  return text.toLowerCase().normalize("NFKC").replace(/[^a-z0-9가-힣]/g, "");
}

/** 공백·기호를 제거한 비교용 문자열 */
export function normalizeShoeSearch(text: string): string {
  return compact(text ?? "");
}

/**
 * 카탈로그 한 벌의 검색 인덱스를 만든다 (클라이언트에서 한 번만 계산)
 *  · 영문 브랜드·모델·버전 + 한글 브랜드 별칭 + 한글 모델 별칭을 모두 담는다.
 */
export type ShoeSearchIndexEntry = {
  shoe: CatalogShoe;
  haystack: string; // 공백 포함 소문자 텍스트
  compactHay: string; // 공백·기호 제거
  modelCompact: string;
  brandCompact: string;
  year: number;
};

export function buildShoeSearchIndex(shoes: CatalogShoe[]): ShoeSearchIndexEntry[] {
  return shoes.map((shoe) => {
    const parts: string[] = [shoe.name ?? "", shoe.brand ?? "", shoe.model ?? "", shoe.version ?? "", shoe.id ?? ""];
    for (const [ko, en] of SHOE_BRAND_ALIASES) {
      if (compact(shoe.brand ?? "") === compact(en)) parts.push(ko);
    }
    const modelLower = (shoe.model ?? "").toLowerCase();
    for (const [ko, en] of SHOE_MODEL_ALIASES) {
      if (modelLower.includes(en)) parts.push(ko);
    }
    const haystack = parts.join(" ").toLowerCase();
    return {
      shoe,
      haystack,
      compactHay: compact(haystack),
      modelCompact: compact(`${shoe.model ?? ""} ${shoe.version ?? ""}`),
      brandCompact: compact(shoe.brand ?? ""),
      year: typeof shoe.year === "number" ? shoe.year : 0,
    };
  });
}

/** 검색어 토큰 분해 — 공백 단위 + 한글 별칭을 영문으로 바꾼 보조 토큰도 함께 */
export function shoeSearchTokens(query: string): string[] {
  const raw = (query ?? "").trim().toLowerCase().normalize("NFKC");
  if (!raw) return [];
  const tokens = raw.split(/\s+/).map(compact).filter(Boolean);
  const out = new Set<string>(tokens);
  // "나이키베이퍼플라이"처럼 붙여 쓴 입력 → 영문 보조 토큰 (nike, vaporfly) 추가
  let translated = raw.replace(/\s+/g, "");
  for (const [ko, en] of SHOE_BRAND_ALIASES) {
    if (translated.includes(ko)) translated = translated.split(ko).join(` ${en} `);
  }
  for (const [ko, en] of SHOE_MODEL_ALIASES) {
    if (translated.includes(ko)) translated = translated.split(ko).join(` ${en} `);
  }
  for (const t of translated.split(/\s+/).map(compact).filter(Boolean)) out.add(t);
  return [...out];
}

export function searchRunningShoes(
  index: ShoeSearchIndexEntry[],
  query: string,
  limit = 8,
): CatalogShoe[] {
  const tokens = shoeSearchTokens(query);
  if (tokens.length === 0) return [];
  const scored: { entry: ShoeSearchIndexEntry; score: number }[] = [];
  for (const entry of index) {
    let score = 0;
    let matchedAll = true;
    for (const token of tokens) {
      if (entry.compactHay.includes(token)) {
        if (entry.modelCompact.startsWith(token)) score += 4;
        else if (entry.modelCompact.includes(token)) score += 3;
        else if (entry.brandCompact.startsWith(token)) score += 2;
        else score += 1;
      } else {
        matchedAll = false;
        break;
      }
    }
    if (matchedAll) scored.push({ entry, score });
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.entry.year - a.entry.year ||
      a.entry.shoe.name.localeCompare(b.entry.shoe.name),
  );
  return scored.slice(0, limit).map((s) => s.entry.shoe);
}

// ─────────────────────────────────────────────────────────────
// DB 행 타입 · 누적 거리 집계
// ─────────────────────────────────────────────────────────────

export type MemberShoeRow = {
  id: string;
  member_id: string;
  catalog_id: string | null;
  brand: string | null;
  model: string | null;
  nickname: string | null;
  category: string | null;
  weight_g: number | string | null;
  drop_mm: number | string | null;
  stack_heel_mm: number | string | null;
  stack_forefoot_mm: number | string | null;
  plate: string | null;
  foam: string | null;
  initial_km: number | string;
  target_km: number | string;
  is_default: boolean;
  status: ShoeStatus | string;
  purchased_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type MemberShoeView = {
  id: string;
  catalogId: string | null;
  brand: string | null;
  model: string | null;
  nickname: string | null;
  category: string | null;
  weightG: number | null;
  dropMm: number | null;
  stackHeelMm: number | null;
  stackForefootMm: number | null;
  plate: string | null;
  foam: string | null;
  initialKm: number;
  loggedKm: number;
  totalKm: number;
  targetKm: number;
  isDefault: boolean;
  status: ShoeStatus;
  purchasedAt: string | null;
  notes: string | null;
  wear: ShoeWear;
  percent: number;
  createdAt: string;
  fullName: string;
  displayName: string;
  specChips: string[];
};

export type ShoeLogLike = {
  shoe_id?: string | null;
  distance_km?: number | string | null;
};

/** 서버 SSR → 클라이언트로 넘기는 신발장 한 벌 */
export type ShoeBoard = {
  tableReady: boolean;
  shoes: MemberShoeView[];
};

export const EMPTY_SHOE_BOARD: ShoeBoard = { tableReady: false, shoes: [] };

function nullableNum(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * 신발별 누적 거리 = initial_km + 연결된 기록의 distance_km(실제 원거리) 합계.
 *  · credited_km / season_counted_km 는 절대 쓰지 않는다 — 시즌 룰·20km 캡·배수와 무관하게 원거리 100%.
 */
export function computeShoeLoggedKm(logs: ShoeLogLike[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const log of logs ?? []) {
    const id = log.shoe_id ? String(log.shoe_id) : "";
    if (!id) continue;
    const km = Number(log.distance_km ?? 0);
    if (!Number.isFinite(km) || km <= 0) continue;
    map.set(id, (map.get(id) ?? 0) + km);
  }
  const out = new Map<string, number>();
  for (const [k, v] of map) out.set(k, roundKm(v));
  return out;
}

export function toMemberShoeView(row: MemberShoeRow, loggedKmRaw: number): MemberShoeView {
  const initialKm = roundKm(Number(row.initial_km ?? 0));
  const loggedKm = roundKm(Number(loggedKmRaw ?? 0));
  const totalKm = roundKm(initialKm + loggedKm);
  const targetKm = roundKm(Number(row.target_km ?? SHOE_MANUAL_DEFAULT_KM));
  const status: ShoeStatus = row.status === "retired" ? "retired" : "active";
  const plate = isShoePlate(row.plate) ? row.plate : null;
  const category = isShoeCategory(row.category) ? row.category : row.category ? "other" : null;
  const view: MemberShoeView = {
    id: String(row.id),
    catalogId: row.catalog_id ?? null,
    brand: row.brand ?? null,
    model: row.model ?? null,
    nickname: row.nickname ?? null,
    category,
    weightG: nullableNum(row.weight_g),
    dropMm: nullableNum(row.drop_mm),
    stackHeelMm: nullableNum(row.stack_heel_mm),
    stackForefootMm: nullableNum(row.stack_forefoot_mm),
    plate,
    foam: row.foam ?? null,
    initialKm,
    loggedKm,
    totalKm,
    targetKm,
    isDefault: Boolean(row.is_default) && status === "active",
    status,
    purchasedAt: row.purchased_at ?? null,
    notes: row.notes ?? null,
    wear: shoeWear(totalKm, targetKm),
    percent: shoePercent(totalKm, targetKm),
    createdAt: row.created_at,
    fullName: shoeFullName({ brand: row.brand, model: row.model, version: null }),
    displayName: shoeDisplayName({
      brand: row.brand,
      model: row.model,
      version: null,
      nickname: row.nickname,
    }),
    specChips: formatShoeSpecChips({
      weightG: nullableNum(row.weight_g),
      dropMm: nullableNum(row.drop_mm),
      stackHeelMm: nullableNum(row.stack_heel_mm),
      stackForefootMm: nullableNum(row.stack_forefoot_mm),
      plate,
    }),
  };
  return view;
}

/** 활성 먼저 · 기본 먼저 · 최근 등록순 (은퇴한 신발은 아래로) */
export function sortMemberShoeViews<T extends { status: string; isDefault: boolean; createdAt: string }>(shoes: T[]): T[] {
  return [...shoes].sort((a, b) => {
    const aRet = a.status === "retired" ? 1 : 0;
    const bRet = b.status === "retired" ? 1 : 0;
    if (aRet !== bRet) return aRet - bRet;
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
}

// ─────────────────────────────────────────────────────────────
// 입력값 정제 (신발 추가·수정 API 공용)
// ─────────────────────────────────────────────────────────────

export type ShoeInputValue = {
  catalogId: string | null;
  brand: string | null;
  model: string;
  nickname: string | null;
  category: ShoeCategory;
  weightG: number | null;
  dropMm: number | null;
  stackHeelMm: number | null;
  stackForefootMm: number | null;
  plate: ShoePlate | null;
  foam: string | null;
  initialKm: number;
  targetKm: number;
  isDefault?: boolean;
  purchasedAt: string | null;
  notes: string | null;
};

export type ShoeInputParseResult =
  | { ok: true; value: ShoeInputValue }
  | { ok: false; error: string };

function parseText(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim().replace(/\s+/g, " ");
  if (!s) return null;
  return s.slice(0, maxLen);
}

function parseNumField(
  value: unknown,
  opts: { min: number; max: number },
): { ok: true; value: number | null } | { ok: false } {
  if (value === null || value === undefined || value === "") return { ok: true, value: null };
  const n = Number(value);
  if (!Number.isFinite(n) || n < opts.min || n > opts.max) return { ok: false };
  const rounded = Math.round(n * 10) / 10;
  return { ok: true, value: rounded };
}

/**
 * 신발 추가·수정 요청 본문 검증.
 *  · 모델명 필수 (브랜드 없이 모델만도 허용) · 적정 수명 > 0 · 기존 거리 >= 0
 *  · 카테고리 비었으면 'other', 적정 수명 비었으면 카테고리 기준 자동 지정
 */
export function parseShoeInput(raw: Record<string, unknown>): ShoeInputParseResult {
  const model = parseText(raw.model, 80);
  if (!model) return { ok: false, error: "신발 모델명을 입력해 주세요." };

  const brand = parseText(raw.brand, 60);
  const nickname = parseText(raw.nickname, 60);
  const foam = parseText(raw.foam, 80);
  const notes = parseText(raw.notes, 300);
  const catalogId = parseText(raw.catalogId, 120);

  const categoryRaw = typeof raw.category === "string" ? raw.category.trim() : "";
  const category: ShoeCategory = isShoeCategory(categoryRaw) ? categoryRaw : "other";

  const plateRaw = typeof raw.plate === "string" ? raw.plate.trim() : "";
  const plate: ShoePlate | null = isShoePlate(plateRaw) ? plateRaw : null;

  const weight = parseNumField(raw.weightG, { min: 0, max: 600 });
  if (!weight.ok) return { ok: false, error: "무게(g)는 0~600 사이 숫자로 입력해 주세요." };
  const drop = parseNumField(raw.dropMm, { min: 0, max: 40 });
  if (!drop.ok) return { ok: false, error: "드롭(mm)은 0~40 사이 숫자로 입력해 주세요." };
  const heel = parseNumField(raw.stackHeelMm, { min: 0, max: 100 });
  if (!heel.ok) return { ok: false, error: "힐 스택(mm)은 0~100 사이 숫자로 입력해 주세요." };
  const fore = parseNumField(raw.stackForefootMm, { min: 0, max: 100 });
  if (!fore.ok) return { ok: false, error: "포어풋 스택(mm)은 0~100 사이 숫자로 입력해 주세요." };

  const initialRaw = raw.initialKm === "" || raw.initialKm === null || raw.initialKm === undefined ? 0 : Number(raw.initialKm);
  if (!Number.isFinite(initialRaw) || initialRaw < 0 || initialRaw > 100000) {
    return { ok: false, error: "기존에 뛴 거리(km)는 0 이상 숫자로 입력해 주세요." };
  }
  const initialKm = roundKm(initialRaw);

  const recommended = recommendedShoeTargetKm(category, plate);
  const targetRaw =
    raw.targetKm === "" || raw.targetKm === null || raw.targetKm === undefined ? recommended : Number(raw.targetKm);
  if (!Number.isFinite(targetRaw) || targetRaw <= 0 || targetRaw > 5000) {
    return { ok: false, error: "적정 수명(km)은 0보다 크고 5000 이하로 입력해 주세요." };
  }
  const targetKm = roundKm(targetRaw);

  let purchasedAt: string | null = null;
  if (typeof raw.purchasedAt === "string" && raw.purchasedAt.trim()) {
    const p = raw.purchasedAt.trim().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(p)) purchasedAt = p;
  }

  return {
    ok: true,
    value: {
      catalogId,
      brand,
      model,
      nickname,
      category,
      weightG: weight.value,
      dropMm: drop.value,
      stackHeelMm: heel.value,
      stackForefootMm: fore.value,
      plate,
      foam,
      initialKm,
      targetKm,
      isDefault: Boolean(raw.isDefault),
      purchasedAt,
      notes,
    },
  };
}

/** 마이그레이션 미적용(테이블·컬럼 없음) 오류 판별 — 화면이 깨지지 않게 안전 폴백 */
export function isMissingShoeSchema(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "42703" || error.code === "PGRST204" || error.code === "PGRST205") {
    return true;
  }
  const message = error.message ?? "";
  return message.includes("crew_member_shoes") || message.includes("shoe_id");
}
