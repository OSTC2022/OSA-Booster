/**
 * 크루원 「👟 내 신발장」 단위 테스트 — lib/member-shoes.ts + 오픈 데이터 카탈로그
 *   실행: node --test scripts/member-shoes.test.mjs   (booster-crew 폴더에서)
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import {
  SHOE_CATALOG_ATTRIBUTION,
  SHOE_CATALOG_URL,
  SHOE_CATEGORIES,
  SHOE_CATEGORY_LABELS,
  SHOE_PLATE_LABELS,
  SHOE_TARGET_KM_BY_CATEGORY,
  buildShoeSearchIndex,
  computeShoeLoggedKm,
  formatShoeGauge,
  formatShoeKm,
  formatShoeSpecChips,
  isMissingShoeSchema,
  normalizeShoeSearch,
  parseShoeInput,
  recommendedShoeTargetKm,
  searchRunningShoes,
  shoeBarWidthPct,
  shoeDisplayName,
  shoeFullName,
  shoePercent,
  shoeSearchTokens,
  shoeWear,
  shoeWearLabel,
  sortMemberShoeViews,
  toMemberShoeView,
} from "../lib/member-shoes.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CATALOG_PATH = path.join(HERE, "..", "public", "data", "running-shoes-catalog.json");
const catalog = JSON.parse(readFileSync(CATALOG_PATH, "utf8"));
const catalogIndex = buildShoeSearchIndex(catalog.shoes);

// ─────────────────────────────────────────────────────────────
// 1) 카테고리별 적정 수명(km)
// ─────────────────────────────────────────────────────────────

test("카테고리별 적정 수명 — 레이싱 400 · 템포 500 · 트레일 600 · 데일리/맥스쿠션 700 · 기타 600", () => {
  assert.deepEqual(SHOE_TARGET_KM_BY_CATEGORY, {
    "road-race": 400,
    "road-tempo": 500,
    trail: 600,
    "road-daily": 700,
    "road-max-cushion": 700,
    other: 600,
  });
  assert.equal(recommendedShoeTargetKm("road-race", "carbon"), 400);
  assert.equal(recommendedShoeTargetKm("road-race", null), 400);
  assert.equal(recommendedShoeTargetKm("road-tempo", null), 500);
  assert.equal(recommendedShoeTargetKm("road-tempo", "nylon"), 500);
  assert.equal(recommendedShoeTargetKm("road-tempo", "carbon"), 400);
  assert.equal(recommendedShoeTargetKm("road-tempo", "carbon_composite"), 400);
  assert.equal(recommendedShoeTargetKm("road-tempo", "pebax"), 400);
  assert.equal(recommendedShoeTargetKm("trail", "carbon"), 600);
  assert.equal(recommendedShoeTargetKm("trail", null), 600);
  assert.equal(recommendedShoeTargetKm("road-daily", null), 700);
  assert.equal(recommendedShoeTargetKm("road-daily", "carbon"), 700);
  assert.equal(recommendedShoeTargetKm("road-max-cushion", null), 700);
  assert.equal(recommendedShoeTargetKm("road-max-cushion", "carbon"), 700);
  assert.equal(recommendedShoeTargetKm("other", null), 600);
  assert.equal(recommendedShoeTargetKm(null, null), 600);
  assert.equal(recommendedShoeTargetKm("알수없음", "carbon"), 600);
});

test("카테고리·플레이트 표시 라벨 — 6개 카테고리 모두 라벨 보유", () => {
  assert.equal(SHOE_CATEGORIES.length, 6);
  for (const c of SHOE_CATEGORIES) {
    assert.ok(SHOE_CATEGORY_LABELS[c.id], `${c.id} 라벨`);
    assert.ok(c.hint.includes("km"), `${c.id} 힌트에 km`);
  }
  assert.equal(SHOE_PLATE_LABELS.carbon, "카본");
  assert.equal(SHOE_PLATE_LABELS.carbon_composite, "카본");
});

// ─────────────────────────────────────────────────────────────
// 2) 수명 게이지 — 0~79% 블루(ok) / 80~99% 앰버(soon) / 100%+ 레드(replace)
// ─────────────────────────────────────────────────────────────

test("shoeWear 경계값 — 79.x% ok · 80% soon · 99.x% soon · 100% replace · 150% replace", () => {
  assert.equal(shoeWear(0, 700), "ok");
  assert.equal(shoeWear(320.4, 700), "ok"); // 45.8%
  assert.equal(shoeWear(559.99, 700), "ok"); // 79.998%
  assert.equal(shoeWear(560, 700), "soon"); // 정확히 80%
  assert.equal(shoeWear(699.99, 700), "soon");
  assert.equal(shoeWear(700, 700), "replace"); // 정확히 100%
  assert.equal(shoeWear(840, 700), "replace");
  assert.equal(shoeWear(1050, 700), "replace");
  // 방어: 목표 0·음수·NaN → ok
  assert.equal(shoeWear(100, 0), "ok");
  assert.equal(shoeWear(100, -10), "ok");
  assert.equal(shoeWear(Number.NaN, 700), "ok");
});

test("게이지 라벨 — soon '교체 준비' · replace '교체 권장'", () => {
  assert.equal(shoeWearLabel("ok"), "사용 중");
  assert.equal(shoeWearLabel("soon"), "교체 준비");
  assert.equal(shoeWearLabel("replace"), "교체 권장");
});

test("게이지 텍스트·퍼센트 — '320.4 / 700 km (46%)'", () => {
  assert.equal(shoePercent(320.4, 700), 46);
  assert.equal(shoeBarWidthPct(320.4, 700), 46);
  assert.equal(shoeBarWidthPct(840, 700), 100); // 120% → 바 폭은 100
  assert.equal(shoePercent(840, 700), 120);
  assert.equal(shoePercent(0, 700), 0);
  assert.equal(shoePercent(50, 0), 0);
  assert.equal(formatShoeKm(320.44), "320.4");
  assert.equal(formatShoeGauge(320.4, 700), "320.4 / 700 km (46%)");
  assert.equal(formatShoeGauge(0, 400), "0.0 / 400 km (0%)");
  assert.equal(formatShoeGauge(420, 400), "420.0 / 400 km (105%)");
});

// ─────────────────────────────────────────────────────────────
// 3) 스펙 칩 · 표시 이름
// ─────────────────────────────────────────────────────────────

test("스펙 칩 — 228g · 8mm · 39/31mm · 카본 (값 있는 것만)", () => {
  assert.deepEqual(
    formatShoeSpecChips({ weightG: 228, dropMm: 8, stackHeelMm: 39, stackForefootMm: 31, plate: "carbon" }),
    ["228g", "8mm", "39/31mm", "카본"],
  );
  assert.deepEqual(
    formatShoeSpecChips({ weightG: 190, dropMm: 6, stackHeelMm: 36, plate: "carbon_composite" }),
    ["190g", "6mm", "힐 36mm", "카본"],
  );
  assert.deepEqual(formatShoeSpecChips({ dropMm: 8, stackForefootMm: 30, plate: "nylon" }), [
    "8mm",
    "포어 30mm",
    "나일론",
  ]);
  assert.deepEqual(formatShoeSpecChips({}), []);
  // 알 수 없는 plate 값은 칩에 넣지 않는다
  assert.deepEqual(formatShoeSpecChips({ weightG: 200, plate: "weird" }), ["200g"]);
});

test("표시 이름 — 별칭 우선, 없으면 브랜드+모델", () => {
  assert.equal(shoeFullName({ brand: "Nike", model: "Vaporfly 4", version: null }), "Nike Vaporfly 4");
  assert.equal(
    shoeDisplayName({ brand: "Nike", model: "Vaporfly 4", version: null, nickname: "출근용" }),
    "출근용",
  );
  assert.equal(
    shoeDisplayName({ brand: "ASICS", model: "Novablast 6", version: null, nickname: null }),
    "ASICS Novablast 6",
  );
  assert.equal(shoeDisplayName({ brand: null, model: "직접입력화", version: null, nickname: "  " }), "직접입력화");
});

// ─────────────────────────────────────────────────────────────
// 4) 오픈 데이터 카탈로그 (ShoeGeometry + Drop & Stack 병합, CC BY 4.0)
// ─────────────────────────────────────────────────────────────

test("카탈로그 파일 — 300종 이상 · 스키마 · 출처 표기(CC BY 4.0)", () => {
  assert.equal(SHOE_CATALOG_URL, "/data/running-shoes-catalog.json");
  assert.ok(catalog.count >= 300, `count=${catalog.count}`);
  assert.equal(catalog.count, catalog.shoes.length);
  assert.equal(catalog.license, "CC BY 4.0");
  assert.ok(SHOE_CATALOG_ATTRIBUTION.includes("ShoeGeometry"));
  assert.ok(SHOE_CATALOG_ATTRIBUTION.includes("Drop & Stack"));
  assert.ok(SHOE_CATALOG_ATTRIBUTION.includes("CC BY 4.0"));
  const srcNames = catalog.sources.map((s) => s.name);
  assert.ok(srcNames.includes("ShoeGeometry"));
  assert.ok(srcNames.includes("Drop & Stack"));
  assert.ok(catalog.sources.every((s) => s.url.startsWith("https://")));
});

test("카탈로그 무결성 — id·이름 유일 · 카테고리 유효 · 권장 수명 자동값 일치", () => {
  const ids = new Set();
  const names = new Set();
  for (const s of catalog.shoes) {
    assert.ok(s.id && typeof s.id === "string", "id");
    assert.ok(!ids.has(s.id), `중복 id ${s.id}`);
    ids.add(s.id);
    assert.ok(!names.has(s.name), `중복 이름 ${s.name}`);
    names.add(s.name);
    assert.ok(s.brand && s.model, `${s.id} 브랜드·모델`);
    assert.ok(s.category in SHOE_TARGET_KM_BY_CATEGORY, `${s.id} 카테고리 ${s.category}`);
    assert.equal(
      s.targetKm,
      recommendedShoeTargetKm(s.category, s.plate),
      `${s.name} 권장 수명(${s.targetKm}) != 규칙값`,
    );
    assert.ok(["shoegeometry", "dropandstack"].includes(s.sources[0]));
    if (s.weightG != null) assert.ok(s.weightG > 0 && s.weightG < 600, `${s.name} 무게`);
  }
});

test("두 데이터셋 병합 — 50종 이상이 양쪽 출처 · Drop & Stack 단독 최신 모델도 포함", () => {
  const both = catalog.shoes.filter((s) => s.sources.includes("shoegeometry") && s.sources.includes("dropandstack"));
  assert.ok(both.length >= 50, `merged=${both.length}`);
  const dsOnly = catalog.shoes.filter((s) => s.sources.length === 1 && s.sources[0] === "dropandstack");
  assert.ok(dsOnly.length >= 5, `dsOnly=${dsOnly.length}`);
  // 대표 병합 사례: Nike Vaporfly 4 · ASICS Novablast 6
  const vf4 = catalog.shoes.find((s) => s.name === "Nike Vaporfly 4");
  assert.ok(vf4, "Nike Vaporfly 4 존재");
  assert.ok(vf4.sources.includes("dropandstack"));
  assert.equal(vf4.category, "road-race");
  assert.equal(vf4.plate, "carbon");
  assert.equal(vf4.targetKm, 400);
  const nb6 = catalog.shoes.find((s) => s.name === "ASICS Novablast 6");
  assert.ok(nb6);
  assert.equal(nb6.targetKm, 700);
  // Drop & Stack 용도 분류가 반영됨 (road-daily · road-max-cushion · road-tempo · road-race · trail)
  for (const cat of ["road-daily", "road-max-cushion", "road-tempo", "road-race", "trail"]) {
    assert.ok(catalog.shoes.some((s) => s.category === cat), `카테고리 ${cat} 존재`);
  }
  // 레이싱화·카본 템포화는 400km, 트레일은 600km
  assert.ok(catalog.shoes.filter((s) => s.category === "road-race").every((s) => s.targetKm === 400));
  assert.ok(catalog.shoes.filter((s) => s.category === "trail").every((s) => s.targetKm === 600));
});

// ─────────────────────────────────────────────────────────────
// 5) 자동완성 검색 — 한글 브랜드 별칭 · 영문/한글 모델 일부 입력
// ─────────────────────────────────────────────────────────────

test("normalizeShoeSearch · shoeSearchTokens — 공백·기호 무시, 한글 별칭 → 영문 보조 토큰", () => {
  assert.equal(normalizeShoeSearch("  Nike Vaporfly 4 "), "nikevaporfly4");
  assert.equal(normalizeShoeSearch("New-Balance 1080"), "newbalance1080");
  const tokens = shoeSearchTokens("나이키 베이퍼플라이");
  assert.ok(tokens.includes("나이키"));
  assert.ok(tokens.includes("베이퍼플라이"));
  assert.ok(tokens.includes("nike"));
  assert.ok(tokens.includes("vaporfly"));
  // 붙여쓰기
  const joined = shoeSearchTokens("나이키베이퍼플라이");
  assert.ok(joined.includes("vaporfly"));
  assert.deepEqual(shoeSearchTokens("   "), []);
});

test("검색 — 'vaporfly' → Nike Vaporfly 3·4", () => {
  const r = searchRunningShoes(catalogIndex, "vaporfly", 8);
  assert.ok(r.length >= 2, `results=${r.length}`);
  assert.ok(r.some((s) => s.name === "Nike Vaporfly 4"));
  assert.ok(r.some((s) => s.name === "Nike Vaporfly 3"));
  assert.ok(r.every((s) => s.name.toLowerCase().includes("vaporfly")));
  // 대소문자 무시
  const upper = searchRunningShoes(catalogIndex, "VAPORFLY", 8);
  assert.deepEqual(
    upper.map((s) => s.id),
    r.map((s) => s.id),
  );
});

test("검색 — '나이키' · '아식스' 한글 브랜드 별칭이 해당 브랜드만 반환", () => {
  const nike = searchRunningShoes(catalogIndex, "나이키", 8);
  assert.ok(nike.length > 0 && nike.length <= 8);
  assert.ok(nike.every((s) => s.brand === "Nike"), JSON.stringify(nike.map((s) => s.name)));

  const asics = searchRunningShoes(catalogIndex, "아식스", 8);
  assert.ok(asics.length > 0);
  assert.ok(asics.every((s) => s.brand === "ASICS"));

  const hoka = searchRunningShoes(catalogIndex, "호카", 8);
  assert.ok(hoka.length > 0 && hoka.every((s) => s.brand === "Hoka"));

  const nb = searchRunningShoes(catalogIndex, "뉴발란스", 8);
  assert.ok(nb.length > 0 && nb.every((s) => s.brand === "New Balance"));

  const saucony = searchRunningShoes(catalogIndex, "써코니", 8);
  assert.ok(saucony.length > 0 && saucony.every((s) => s.brand === "Saucony"));

  const adidas = searchRunningShoes(catalogIndex, "아디다스", 8);
  assert.ok(adidas.length > 0 && adidas.every((s) => s.brand === "Adidas"));

  const brooks = searchRunningShoes(catalogIndex, "브룩스", 8);
  assert.ok(brooks.length > 0 && brooks.every((s) => s.brand === "Brooks"));

  const mizuno = searchRunningShoes(catalogIndex, "미즈노", 8);
  assert.ok(mizuno.length > 0 && mizuno.every((s) => s.brand === "Mizuno"));

  const salomon = searchRunningShoes(catalogIndex, "살로몬", 8);
  assert.ok(salomon.length > 0 && salomon.every((s) => s.brand === "Salomon"));

  const on = searchRunningShoes(catalogIndex, "온", 8);
  assert.ok(on.length > 0 && on.some((s) => s.brand === "On"));

  const puma = searchRunningShoes(catalogIndex, "푸마", 8);
  assert.ok(puma.length > 0 && puma.every((s) => s.brand === "Puma"));
});

test("검색 — 'novablast' · '노바블라스트' · '아식스 노바블라스트' 모두 ASICS Novablast", () => {
  for (const q of ["novablast", "노바블라스트", "아식스 노바블라스트", "나이키 베이퍼플라이"]) {
    const r = searchRunningShoes(catalogIndex, q, 8);
    assert.ok(r.length > 0, `q=${q} 결과 있음`);
  }
  const nb = searchRunningShoes(catalogIndex, "novablast", 8);
  assert.ok(nb.some((s) => s.name === "ASICS Novablast 6"));
  assert.ok(nb.every((s) => s.name.toLowerCase().includes("novablast")));
  const nbKo = searchRunningShoes(catalogIndex, "노바블라스트", 8);
  assert.ok(nbKo.some((s) => s.name === "ASICS Novablast 6"));
  const combo = searchRunningShoes(catalogIndex, "아식스 노바블라스트", 8);
  assert.ok(combo.some((s) => s.name === "ASICS Novablast 6"));
  const vfKo = searchRunningShoes(catalogIndex, "나이키 베이퍼플라이", 8);
  assert.ok(vfKo.some((s) => s.name === "Nike Vaporfly 4"));
});

test("검색 — 부분 문자열 · 한글 모델 별칭 · 결과 없음 · limit", () => {
  assert.ok(searchRunningShoes(catalogIndex, "클리프턴", 8).some((s) => s.name.startsWith("Hoka Clifton")));
  assert.ok(searchRunningShoes(catalogIndex, "clifton", 8).every((s) => s.name.toLowerCase().includes("clifton")));
  assert.ok(searchRunningShoes(catalogIndex, "metaspeed", 8).some((s) => s.brand === "ASICS"));
  assert.ok(searchRunningShoes(catalogIndex, "메타스피드", 8).some((s) => s.brand === "ASICS"));
  assert.deepEqual(searchRunningShoes(catalogIndex, "", 8), []);
  assert.deepEqual(searchRunningShoes(catalogIndex, "zzzz-no-shoe-zzzz", 8), []);
  const limited = searchRunningShoes(catalogIndex, "a", 5);
  assert.ok(limited.length <= 5);
});

// ─────────────────────────────────────────────────────────────
// 6) 누적 거리 집계 — initial_km + distance_km 합계 (원거리 100%, credited_km 무시)
// ─────────────────────────────────────────────────────────────

test("computeShoeLoggedKm — distance_km 만 합산 (credited_km·season_counted_km·미지정 기록 무시)", () => {
  const map = computeShoeLoggedKm([
    // 시즌 룰로 credited_km 가 20km 로 잘려 있어도 실제 원거리 25km 를 그대로 쓴다
    { shoe_id: "s1", distance_km: 25, credited_km: 20, season_counted_km: 20 },
    { shoe_id: "s1", distance_km: "5.5", credited_km: "5.5" },
    { shoe_id: null, distance_km: 100 }, // 미지정 기록은 어느 신발에도 안 들어감
    { shoe_id: "", distance_km: 50 },
    { shoe_id: "s2", distance_km: 0 },
    { shoe_id: "s2", distance_km: -3 }, // 비정상 음수 무시
    { shoe_id: "s2", distance_km: 10.234 },
    { shoe_id: "s3", distance_km: null },
  ]);
  assert.equal(map.get("s1"), 30.5);
  assert.equal(map.get("s2"), 10.23);
  assert.equal(map.has("s3"), false);
  assert.equal(map.size, 2);
  assert.deepEqual([...computeShoeLoggedKm([]).keys()], []);
});

test("toMemberShoeView — 누적 = initial_km + logged_km · 게이지 · 스펙 칩", () => {
  const row = {
    id: "shoe-1",
    member_id: "m1",
    catalog_id: "nike-vaporfly-4",
    brand: "Nike",
    model: "Vaporfly 4",
    nickname: "레이스용",
    category: "road-race",
    weight_g: "190",
    drop_mm: "6",
    stack_heel_mm: "36",
    stack_forefoot_mm: "30",
    plate: "carbon",
    foam: "ZoomX",
    initial_km: "120",
    target_km: "400",
    is_default: true,
    status: "active",
    purchased_at: null,
    notes: null,
    created_at: "2026-12-26T00:00:00Z",
    updated_at: "2026-12-26T00:00:00Z",
  };
  const v = toMemberShoeView(row, 5.5);
  assert.equal(v.initialKm, 120);
  assert.equal(v.loggedKm, 5.5);
  assert.equal(v.totalKm, 125.5);
  assert.equal(v.percent, 31);
  assert.equal(v.wear, "ok");
  assert.equal(v.isDefault, true);
  assert.equal(v.displayName, "레이스용");
  assert.equal(v.fullName, "Nike Vaporfly 4");
  assert.deepEqual(v.specChips, ["190g", "6mm", "36/30mm", "카본"]);

  // 80% 앰버
  const soon = toMemberShoeView({ ...row, initial_km: 0, target_km: 700, is_default: false }, 560);
  assert.equal(soon.wear, "soon");
  assert.equal(formatShoeGauge(soon.totalKm, soon.targetKm), "560.0 / 700 km (80%)");

  // 100%+ 레드
  const replace = toMemberShoeView({ ...row, initial_km: 0, target_km: 700 }, 735.5);
  assert.equal(replace.wear, "replace");
  assert.equal(replace.percent, 105);

  // 은퇴한 신발은 기본 해제
  const retired = toMemberShoeView({ ...row, status: "retired", is_default: true }, 0);
  assert.equal(retired.isDefault, false);
  assert.equal(retired.status, "retired");
});

test("sortMemberShoeViews — 활성(기본 먼저) → 활성 → 은퇴(최근 등록순)", () => {
  const base = { status: "active", isDefault: false };
  const list = [
    { id: "retired-old", status: "retired", isDefault: false, createdAt: "2026-01-01" },
    { id: "active-old", status: "active", isDefault: false, createdAt: "2026-12-01" },
    { id: "default", status: "active", isDefault: true, createdAt: "2026-11-01" },
    { id: "active-new", status: "active", isDefault: false, createdAt: "2026-12-20" },
    { id: "retired-new", status: "retired", isDefault: false, createdAt: "2026-12-25" },
    { ...base, id: "x" },
  ];
  const sorted = sortMemberShoeViews(list).map((s) => s.id);
  assert.equal(sorted[0], "default");
  assert.ok(sorted.indexOf("active-new") < sorted.indexOf("active-old"));
  assert.ok(sorted.indexOf("active-old") < sorted.indexOf("retired-new"));
  assert.ok(sorted.indexOf("retired-new") < sorted.indexOf("retired-old"));
});

// ─────────────────────────────────────────────────────────────
// 7) 입력값 정제 (신발 추가·수정 API)
// ─────────────────────────────────────────────────────────────

test("parseShoeInput — 카탈로그 선택값 정상 저장 · 빈 값은 기본값", () => {
  const res = parseShoeInput({
    catalogId: "nike-vaporfly-4",
    brand: " Nike ",
    model: " Vaporfly 4 ",
    nickname: " 레이스용 ",
    category: "road-race",
    weightG: "190",
    dropMm: "6",
    stackHeelMm: "36",
    stackForefootMm: "30",
    plate: "carbon",
    foam: "ZoomX",
    initialKm: "120.456",
    targetKm: "400",
    isDefault: true,
  });
  assert.equal(res.ok, true);
  assert.equal(res.value.brand, "Nike");
  assert.equal(res.value.model, "Vaporfly 4");
  assert.equal(res.value.nickname, "레이스용");
  assert.equal(res.value.category, "road-race");
  assert.equal(res.value.weightG, 190);
  assert.equal(res.value.dropMm, 6);
  assert.equal(res.value.stackHeelMm, 36);
  assert.equal(res.value.stackForefootMm, 30);
  assert.equal(res.value.plate, "carbon");
  assert.equal(res.value.initialKm, 120.46);
  assert.equal(res.value.targetKm, 400);
  assert.equal(res.value.isDefault, true);

  // 숫자 필드 비움 → null · 카테고리 없음 → other · 수명 없음 → 600 · 기존 거리 없음 → 0
  const manual = parseShoeInput({ model: "내 신발" });
  assert.equal(manual.ok, true);
  assert.equal(manual.value.brand, null);
  assert.equal(manual.value.catalogId, null);
  assert.equal(manual.value.category, "other");
  assert.equal(manual.value.weightG, null);
  assert.equal(manual.value.plate, null);
  assert.equal(manual.value.initialKm, 0);
  assert.equal(manual.value.targetKm, 600);
  assert.equal(manual.value.isDefault, false);

  // 적정 수명 비움 + 레이싱화 카테고리 → 자동 400
  const autoTarget = parseShoeInput({ model: "레이스화", category: "road-race", targetKm: "" });
  assert.equal(autoTarget.ok, true);
  assert.equal(autoTarget.value.targetKm, 400);
  const autoTempo = parseShoeInput({ model: "템포", category: "road-tempo", plate: "carbon" });
  assert.equal(autoTempo.value.targetKm, 400);
  const autoCushion = parseShoeInput({ model: "맥스", category: "road-max-cushion" });
  assert.equal(autoCushion.value.targetKm, 700);
});

test("parseShoeInput — 잘못된 입력 거부 (모델 없음 · 수명 ≤ 0 · 음수 거리 · 범위 밖)", () => {
  assert.equal(parseShoeInput({ model: "   " }).ok, false);
  assert.equal(parseShoeInput({ brand: "Nike" }).ok, false);
  assert.equal(parseShoeInput({ model: "x", targetKm: 0 }).ok, false);
  assert.equal(parseShoeInput({ model: "x", targetKm: -10 }).ok, false);
  assert.equal(parseShoeInput({ model: "x", targetKm: 6000 }).ok, false);
  assert.equal(parseShoeInput({ model: "x", targetKm: "abc" }).ok, false);
  assert.equal(parseShoeInput({ model: "x", initialKm: -1 }).ok, false);
  assert.equal(parseShoeInput({ model: "x", initialKm: 200000 }).ok, false);
  assert.equal(parseShoeInput({ model: "x", weightG: 700 }).ok, false);
  assert.equal(parseShoeInput({ model: "x", dropMm: -2 }).ok, false);
  assert.equal(parseShoeInput({ model: "x", stackHeelMm: 200 }).ok, false);
  // 알 수 없는 카테고리·플레이트는 안전하게 other/null
  const bad = parseShoeInput({ model: "x", category: "hacker", plate: "diamond" });
  assert.equal(bad.ok, true);
  assert.equal(bad.value.category, "other");
  assert.equal(bad.value.plate, null);
});

test("isMissingShoeSchema — 미적용 테이블·컬럼 오류 판별", () => {
  assert.equal(isMissingShoeSchema({ code: "42P01" }), true);
  assert.equal(isMissingShoeSchema({ code: "42703" }), true);
  assert.equal(isMissingShoeSchema({ code: "PGRST204" }), true);
  assert.equal(isMissingShoeSchema({ code: "PGRST205" }), true);
  assert.equal(isMissingShoeSchema({ message: 'relation "crew_member_shoes" does not exist' }), true);
  assert.equal(isMissingShoeSchema({ message: "column shoe_id does not exist" }), true);
  assert.equal(isMissingShoeSchema({ code: "23505", message: "duplicate key" }), false);
  assert.equal(isMissingShoeSchema(null), false);
});
