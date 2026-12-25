/**
 * lib/run-sticker.ts 단위 테스트 (Canvas 없이 순수 데이터 매핑만 검증)
 *   실행: node --test scripts/run-sticker.test.mjs   (booster-crew 폴더에서)
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  STICKER_ACCENTS,
  STICKER_BRAND,
  STICKER_DEFAULT_ACCENT,
  STICKER_HEIGHT,
  STICKER_NO_ROUTE_MESSAGE,
  STICKER_NO_ROUTE_TITLE,
  STICKER_NO_SPLIT_MESSAGE,
  STICKER_NO_SPLIT_TITLE,
  STICKER_ROUTE_MAX_POINTS,
  STICKER_SPLIT_AREA_BOTTOM,
  STICKER_SPLIT_AREA_BOTTOM_OVERFLOW,
  STICKER_SPLIT_AREA_TOP,
  STICKER_SPLIT_CENTER_Y,
  STICKER_SPLIT_MAX_ROWS,
  STICKER_SPLIT_MAX_ROW_STEP,
  STICKER_TEMPLATES,
  STICKER_TEXT_THEMES,
  STICKER_WIDTH,
  buildStickerRecord,
  buildStickerViewModel,
  computeSplitLayout,
  computeStickerZone,
  extractKmSplits,
  extractLapSplits,
  extractRoutePointsFromRaw,
  formatStickerClock,
  formatStickerDateDot,
  formatStickerKm,
  formatStickerPace,
  projectStickerRoute,
  stickerAccentById,
  stickerFileName,
  stickerTemplateNotice,
  stickerThemeById,
} from "../lib/run-sticker.ts";

const REAL_LAPS = [
  { index: 1, distanceKm: 1, durationSeconds: 316, paceSecPerKm: 315.97 },
  { index: 2, distanceKm: 1, durationSeconds: 306, paceSecPerKm: 305.92 },
  { index: 3, distanceKm: 1, durationSeconds: 302, paceSecPerKm: 302.08 },
  { index: 4, distanceKm: 1, durationSeconds: 290, paceSecPerKm: 289.98 },
  { index: 5, distanceKm: 1, durationSeconds: 259, paceSecPerKm: 259.05 },
  { index: 6, distanceKm: 1, durationSeconds: 254, paceSecPerKm: 253.64 },
  { index: 7, distanceKm: 1, durationSeconds: 257, paceSecPerKm: 256.7 },
  { index: 8, distanceKm: 1, durationSeconds: 259, paceSecPerKm: 258.68 },
  { index: 9, distanceKm: 1, durationSeconds: 257, paceSecPerKm: 257.03 },
  { index: 10, distanceKm: 1, durationSeconds: 260, paceSecPerKm: 259.5 },
  { index: 11, distanceKm: 1, durationSeconds: 262, paceSecPerKm: 261.73 },
  { index: 12, distanceKm: 1, durationSeconds: 261, paceSecPerKm: 261.1 },
  { index: 13, distanceKm: 1, durationSeconds: 261, paceSecPerKm: 260.8 },
  { index: 14, distanceKm: 0.225, durationSeconds: 58, paceSecPerKm: 259.65 },
];

test("템플릿 8종이 계획서 순서 그대로이고 맨 끝이 GPS 코스 라인 · 브랜드는 CREWONE (타사 로고 없음)", () => {
  assert.deepEqual(
    STICKER_TEMPLATES.map((t) => t.id),
    ["vertical", "minimalBar", "heroNumber", "withHr", "recordCard", "kmSplits", "lapSplits", "route"],
  );
  assert.equal(STICKER_TEMPLATES.length, 8);
  assert.equal(STICKER_TEMPLATES[7].id, "route");
  assert.equal(STICKER_TEMPLATES[7].name, "GPS 코스 라인");
  assert.equal(STICKER_TEMPLATES[7].sub, "지도 없이 뛴 코스 선만 투명하게");
  assert.equal(STICKER_BRAND, "CREWONE");
  assert.equal(STICKER_WIDTH, 1080);
  assert.equal(STICKER_HEIGHT, 1920);
  const all = JSON.stringify([...STICKER_TEMPLATES, ...STICKER_TEXT_THEMES, ...STICKER_ACCENTS]).toLowerCase();
  assert.ok(!all.includes("strava"), "타사 상표 문자열 금지");
});

test("스타일 토글 — 텍스트 화이트/블랙 · 포인트 블루(기본)/오렌지/라임", () => {
  assert.deepEqual(STICKER_TEXT_THEMES.map((t) => t.id), ["white", "black"]);
  assert.deepEqual(STICKER_ACCENTS.map((a) => a.id), ["blue", "orange", "lime"]);
  assert.equal(STICKER_DEFAULT_ACCENT, "blue");
  assert.equal(STICKER_ACCENTS[0].id, STICKER_DEFAULT_ACCENT);
  assert.equal(STICKER_ACCENTS[0].color, "#2563EB");
  assert.equal(stickerThemeById("white").color, "#FFFFFF");
  assert.equal(stickerThemeById("black").color, "#0F172A");
  assert.equal(stickerAccentById("lime").onColor, "#0F172A");
});

test("포맷 — 페이스 · 시간 · 거리 · 날짜", () => {
  assert.equal(formatStickerPace(272.4), "4'32\"");
  assert.equal(formatStickerPace(0), "-");
  assert.equal(formatStickerClock(3601), "1:00:01");
  assert.equal(formatStickerClock(2713), "45:13");
  assert.equal(formatStickerKm(13.22), "13.22");
  assert.equal(formatStickerKm(10.007), "10.01");
  assert.equal(formatStickerDateDot("2026-12-22"), "2026.12.22 (화)");
  assert.equal(stickerFileName("2026-12-22"), "crewone-run-2026-12-22.png");
});

test("buildStickerRecord — 페이스 자동 계산 · 활동 코드 표기 · 심박 유효성", () => {
  const rec = buildStickerRecord({
    id: "x",
    dateKey: "2026-12-22",
    distanceKm: "13.22",
    durationSec: 3601,
    avgHr: 128,
    maxHr: 149,
    activityRaw: "TREADMILL_RUN",
    laps: REAL_LAPS,
  });
  assert.equal(rec.paceSecPerKm, 272);
  assert.equal(rec.activityLabel, "트레드밀 러닝");
  assert.equal(rec.avgHr, 128);
  assert.equal(rec.maxHr, 149);
  assert.equal(buildStickerRecord({ id: "y", dateKey: "2026-12-22", distanceKm: 5, activityRaw: "OUTDOOR_RUN" }).activityLabel, "야외 러닝");
  assert.equal(buildStickerRecord({ id: "z", dateKey: "2026-12-22", distanceKm: 5, avgHr: 5 }).avgHr, null);
});

test("심박 훈련 존 배지 — HRmax 비율 경계", () => {
  assert.equal(computeStickerZone(null, 175), null);
  assert.equal(computeStickerZone(100, 175)?.key, "z1"); // 57%
  assert.equal(computeStickerZone(128, 175)?.key, "z2"); // 73%
  assert.equal(computeStickerZone(128, 175)?.percent, 73);
  assert.equal(computeStickerZone(140, 175)?.key, "z3"); // 80%
  assert.equal(computeStickerZone(150, 175)?.key, "sub"); // 86%
  assert.equal(computeStickerZone(160, 175)?.key, "t"); // 91%
  assert.equal(computeStickerZone(165, 175)?.key, "r10"); // 94%
  assert.equal(computeStickerZone(170, 175)?.key, "vo2"); // 97%
});

test("KM Splits — 실제 1km 랩 13개만 (부분 랩 제외) · 가장 빠른 랩이 100% 막대", () => {
  const km = extractKmSplits(REAL_LAPS);
  assert.equal(km.length, 13);
  assert.ok(km.every((s) => !s.isPartial));
  assert.equal(km[0].label, "1");
  assert.equal(km[0].paceLabel, "5'16\"");
  const fastest = km.reduce((a, b) => (b.paceSecPerKm < a.paceSecPerKm ? b : a));
  assert.equal(fastest.index, 6);
  assert.equal(fastest.barPct, 100);
  assert.ok(km.every((s) => s.barPct >= 35 && s.barPct <= 100));
  const slowest = km.reduce((a, b) => (b.paceSecPerKm > a.paceSecPerKm ? b : a));
  assert.equal(slowest.barPct, 35);
});

test("랩타임 스플릿 — 워치 랩 14개 전체, 마지막 0.225km 부분 랩 표시", () => {
  const laps = extractLapSplits(REAL_LAPS);
  assert.equal(laps.length, 14);
  assert.equal(laps[0].label, "1랩");
  assert.equal(laps[13].label, "14랩");
  assert.equal(laps[13].isPartial, true);
  assert.equal(laps[13].distanceKm, 0.23);
  assert.equal(laps[0].isPartial, false);
});

test("스플릿 데이터가 없으면 빈 배열 + 계획서 고정 안내 문구 (가짜 숫자 생성 금지)", () => {
  assert.deepEqual(extractKmSplits([]), []);
  assert.deepEqual(extractLapSplits(null), []);
  // 400m 간격주 랩만 있으면 KM Splits 는 없다
  const intervals = [{ index: 1, distanceKm: 0.4, durationSeconds: 90, paceSecPerKm: 225 }];
  assert.deepEqual(extractKmSplits(intervals), []);
  assert.equal(extractLapSplits(intervals).length, 1);

  const rec = buildStickerRecord({ id: "a", dateKey: "2026-12-25", distanceKm: 9.66, durationSec: 2617, avgHr: 142 });
  const vm = buildStickerViewModel(rec);
  assert.equal(vm.hasKmSplits, false);
  assert.equal(vm.hasLapSplits, false);
  assert.equal(stickerTemplateNotice("kmSplits", vm), STICKER_NO_SPLIT_MESSAGE);
  assert.equal(stickerTemplateNotice("lapSplits", vm), STICKER_NO_SPLIT_MESSAGE);
  assert.equal(stickerTemplateNotice("vertical", vm), null);
  assert.equal(STICKER_NO_SPLIT_TITLE, "이 기록엔 구간/랩 상세 데이터가 없어요");
  assert.equal(
    STICKER_NO_SPLIT_MESSAGE,
    "앞으로 새로 뛰는 가민 러닝부터 자동으로 채워져요",
  );
  assert.ok(!`${STICKER_NO_SPLIT_TITLE}${STICKER_NO_SPLIT_MESSAGE}`.includes("activityDetails"));
});

test("뷰모델 — 실데이터(13.22km · 1:00:01 · 평균 128bpm)로 스플릿 · 존 배지가 켜진다", () => {
  const rec = buildStickerRecord({
    id: "e660736c",
    dateKey: "2026-12-22",
    distanceKm: 13.22,
    durationSec: 3601,
    avgHr: 128,
    maxHr: 149,
    activityLabel: "트레드밀 러닝",
    laps: REAL_LAPS,
  });
  const vm = buildStickerViewModel(rec, { hrMax: 175 });
  assert.equal(vm.distance, "13.22");
  assert.equal(vm.distanceText, "13.22 km");
  assert.equal(vm.pace, "4'32\"");
  assert.equal(vm.clock, "1:00:01");
  assert.equal(vm.dateDot, "2026.12.22 (화)");
  assert.equal(vm.avgHrText, "128 bpm");
  assert.equal(vm.maxHrText, "최대 149 bpm");
  assert.equal(vm.zone?.label, "Z2 · 유산소 베이스");
  assert.equal(vm.kmSplits.length, 13);
  assert.equal(vm.lapSplits.length, 14);
  assert.equal(stickerTemplateNotice("kmSplits", vm), null);
  assert.equal(stickerTemplateNotice("lapSplits", vm), null);

  // 심박 없는 기록 → withHr 템플릿은 안내 문구
  const noHr = buildStickerViewModel(buildStickerRecord({ id: "b", dateKey: "2026-12-21", distanceKm: 10.59, durationSec: 2778 }));
  assert.equal(noHr.zone, null);
  assert.equal(stickerTemplateNotice("withHr", noHr), "이 기록엔 심박 데이터가 없어요");
});

test("스플릿 행 레이아웃 — 13행은 행 피치를 33% 좁히고 상·하 대칭으로 세로 중앙에 모은다", () => {
  const L = computeSplitLayout(13);
  assert.equal(STICKER_SPLIT_MAX_ROW_STEP, 56);
  // 기존 13행 피치 82px → 56px (약 31.7% 축소)
  assert.equal(L.rowH, 56);
  assert.ok(L.rowH <= Math.round(82 * 0.68));
  // 막대는 여전히 두껍고(34px), 행 사이 간격은 기존 42px → 22px
  assert.equal(L.barH, 34);
  assert.equal(L.rowH - L.barH, 22);
  // 라벨·페이스 글자 크기는 34px 유지 (가독성 무변)
  assert.equal(L.labelSize, 34);
  assert.equal(L.paceSize, 34);
  // 상단 부제(y≈410)와 하단 로고(y≈1646) 사이 중앙: 양쪽 여백 동일
  assert.equal(L.startY, 664);
  assert.equal(L.endY, 1392);
  assert.equal(L.startY - 410, 1646 - L.endY);
  assert.equal(L.startY + L.blockH / 2, STICKER_SPLIT_CENTER_Y);
  assert.equal(L.overflowNoteY, null);
});

test("스플릿 행 레이아웃 — 20행·20행+ 오버플로에서도 겹침·잘림 없음", () => {
  // 정확히 20행 (오버플로 안내 없음)
  const L20 = computeSplitLayout(20);
  assert.ok(L20.rowH <= STICKER_SPLIT_MAX_ROW_STEP && L20.rowH >= 54, `rowH=${L20.rowH}`);
  assert.ok(L20.startY >= STICKER_SPLIT_AREA_TOP);
  assert.ok(L20.endY <= STICKER_SPLIT_AREA_BOTTOM);
  assert.ok(L20.barH >= 32 && L20.labelSize >= 32, `barH=${L20.barH} font=${L20.labelSize}`);
  assert.equal(L20.overflowNoteY, null);

  // 25행 → 20행만 표시 + "… 외 5랩" 안내
  assert.equal(STICKER_SPLIT_MAX_ROWS, 20);
  const L25 = computeSplitLayout(20, { hasOverflow: true });
  assert.ok(L25.rowH <= STICKER_SPLIT_MAX_ROW_STEP && L25.rowH >= 54, `rowH=${L25.rowH}`);
  assert.ok(L25.startY >= STICKER_SPLIT_AREA_TOP);
  assert.ok(L25.endY <= STICKER_SPLIT_AREA_BOTTOM_OVERFLOW);
  assert.ok(L25.overflowNoteY != null && L25.overflowNoteY > L25.endY);
  // 안내 문구(글자 아래끝 ≈ 기준선+6)가 CREWONE 로고 상단(y≈1646)을 넘지 않는다
  assert.ok(L25.overflowNoteY + 8 < 1646);

  // 30행(초과분 안내)도 동일하게 안전
  const L30 = computeSplitLayout(20, { hasOverflow: true });
  assert.deepEqual(L30, L25);

  // 어떤 행 수에서도 행 슬롯이 서로 겹치지 않는다 (barH < rowH)
  for (let n = 1; n <= 20; n++) {
    for (const hasOverflow of [false, true]) {
      const L = computeSplitLayout(n, { hasOverflow });
      assert.ok(L.barH < L.rowH, `n=${n} barH=${L.barH} rowH=${L.rowH}`);
      assert.ok(L.labelSize + 12 <= L.rowH, `n=${n} label=${L.labelSize} rowH=${L.rowH}`);
      assert.ok(L.startY >= STICKER_SPLIT_AREA_TOP, `n=${n} top`);
      const bottom = hasOverflow ? STICKER_SPLIT_AREA_BOTTOM_OVERFLOW : STICKER_SPLIT_AREA_BOTTOM;
      assert.ok(L.endY <= bottom, `n=${n} bottom`);
    }
  }
  // 1~3행도 상한 피치(56)로 지나치게 퍼지지 않는다
  assert.equal(computeSplitLayout(1).rowH, 56);
  assert.equal(computeSplitLayout(3).rowH, 56);
  // 0 이하 입력도 안전
  assert.equal(computeSplitLayout(0).rowH, 56);
});

/* ── 8번 GPS 코스 라인 ──────────────────────────────────────── */

// 오산 운암저수지 둘레를 닮은 샘플 야외 러닝 코스 [lat, lng]
const SAMPLE_ROUTE = [
  [37.1515, 127.0712],
  [37.1522, 127.0721],
  [37.1531, 127.0726],
  [37.154, 127.0718],
  [37.1544, 127.0705],
  [37.1538, 127.0694],
  [37.1528, 127.069],
  [37.152, 127.0698],
  [37.1515, 127.0712],
];

test("extractRoutePointsFromRaw — raw_payload.routePoints([lat, lng][]) 검증 · 5자리 반올림", () => {
  assert.equal(STICKER_ROUTE_MAX_POINTS, 200);
  // 없는 기록·잘못된 타입·점 2개 미만 → 빈 배열 (가짜 코스 금지)
  assert.deepEqual(extractRoutePointsFromRaw(null), []);
  assert.deepEqual(extractRoutePointsFromRaw({}), []);
  assert.deepEqual(extractRoutePointsFromRaw({ routePoints: "nope" }), []);
  assert.deepEqual(extractRoutePointsFromRaw({ routePoints: [[37.15, 127.07]] }), []);
  assert.deepEqual(extractRoutePointsFromRaw({ routePoints: [] }), []);
  // 트레드밀 기록처럼 routePoints 키가 없는 raw_payload
  assert.deepEqual(extractRoutePointsFromRaw({ activityType: "TREADMILL_RUNNING", averageHR: 128 }), []);

  const parsed = extractRoutePointsFromRaw({ routePoints: SAMPLE_ROUTE });
  assert.equal(parsed.length, SAMPLE_ROUTE.length);
  assert.deepEqual(parsed[0], [37.1515, 127.0712]);
  assert.deepEqual(parsed[parsed.length - 1], [37.1515, 127.0712]);

  // 범위 밖·비숫자·형식 깨진 점은 버리고 나머지만 살린다
  const dirty = extractRoutePointsFromRaw({
    routePoints: [
      [37.15, 127.07],
      [95, 127.07], // 위도 범위 밖
      [37.16, 181], // 경도 범위 밖
      ["NaN", 127],
      [37.15], // 길이 부족
      "37.15,127.07",
      [37.150004, 127.071996],
    ],
  });
  assert.deepEqual(dirty, [
    [37.15, 127.07],
    [37.15, 127.072],
  ]);
});

test("extractRoutePointsFromRaw — 200점 초과는 균등 리샘플(첫점·끝점 유지)", () => {
  const many = Array.from({ length: 500 }, (_, i) => [
    37.15 + i * 0.00001,
    127.07 + Math.sin(i / 20) * 0.002,
  ]);
  const pts = extractRoutePointsFromRaw({ routePoints: many });
  assert.equal(pts.length, STICKER_ROUTE_MAX_POINTS);
  assert.deepEqual(pts[0], [Math.round(many[0][0] * 1e5) / 1e5, Math.round(many[0][1] * 1e5) / 1e5]);
  assert.deepEqual(
    pts[pts.length - 1],
    [Math.round(many[many.length - 1][0] * 1e5) / 1e5, Math.round(many[many.length - 1][1] * 1e5) / 1e5],
  );
});

test("GPS 코스 — 빈 상태 문구(기술 용어 금지) · buildStickerRecord → routePoints/hasRoute", () => {
  assert.equal(STICKER_NO_ROUTE_TITLE, "이 기록엔 GPS 코스 데이터가 없어요");
  assert.equal(STICKER_NO_ROUTE_MESSAGE, "야외 러닝을 가민으로 뛰면 코스 선이 자동으로 그려져요");
  assert.ok(!/routePoints|raw_payload|자료|데이터 구조/i.test(`${STICKER_NO_ROUTE_TITLE} ${STICKER_NO_ROUTE_MESSAGE}`.replace("GPS 코스 데이터", "")));

  const treadmill = buildStickerRecord({ id: "t", dateKey: "2026-12-25", distanceKm: 9.66, durationSec: 2617 });
  assert.deepEqual(treadmill.routePoints, []);
  const tmVm = buildStickerViewModel(treadmill);
  assert.equal(tmVm.hasRoute, false);
  assert.equal(stickerTemplateNotice("route", tmVm), STICKER_NO_ROUTE_MESSAGE);

  const outdoor = buildStickerRecord({
    id: "o",
    dateKey: "2026-12-25",
    distanceKm: 10.02,
    durationSec: 2910,
    avgHr: 142,
    activityLabel: "야외 러닝",
    routePoints: SAMPLE_ROUTE,
  });
  assert.equal(outdoor.routePoints.length, SAMPLE_ROUTE.length);
  const vm = buildStickerViewModel(outdoor);
  assert.equal(vm.hasRoute, true);
  assert.equal(stickerTemplateNotice("route", vm), null);
  // 점 1개·잘못된 좌표만 있으면 빈 상태
  const bad = buildStickerRecord({ id: "b", dateKey: "2026-12-25", distanceKm: 5, routePoints: [[37.15, 127.07], [999, 0]] });
  assert.deepEqual(bad.routePoints, []);
});

test("projectStickerRoute — cos(평균 위도) 비율 보정 · 박스 안 비율 유지 중앙 배치", () => {
  assert.equal(projectStickerRoute([], { x: 0, y: 0, w: 100, h: 100 }), null);
  assert.equal(projectStickerRoute([[37.15, 127.07]], { x: 0, y: 0, w: 100, h: 100 }), null);

  const box = { x: 110, y: 470, w: 860, h: 980 };
  const shape = projectStickerRoute(SAMPLE_ROUTE, box);
  assert.ok(shape);
  assert.equal(shape.points.length, SAMPLE_ROUTE.length);
  for (const p of shape.points) {
    assert.ok(p.x >= box.x - 0.01 && p.x <= box.x + box.w + 0.01, `x=${p.x}`);
    assert.ok(p.y >= box.y - 0.01 && p.y <= box.y + box.h + 0.01, `y=${p.y}`);
  }
  // 경로 폭·높이 중 한쪽은 박스에 꼭 맞고, 박스 안 중앙 정렬
  const xs = shape.points.map((p) => p.x);
  const ys = shape.points.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  assert.ok(Math.abs(maxX - minX - shape.width) < 0.02, "그린 폭 = 계산 폭");
  assert.ok(Math.abs(maxY - minY - shape.height) < 0.02, "그린 높이 = 계산 높이");
  assert.ok(Math.abs((minX + maxX) / 2 - (box.x + box.w / 2)) < 0.01, "가로 중앙");
  assert.ok(Math.abs((minY + maxY) / 2 - (box.y + box.h / 2)) < 0.01, "세로 중앙");
  assert.ok(shape.width <= box.w + 0.01 && shape.height <= box.h + 0.01);

  // 비율 보정: 같은 도(度) 차이여도 경도는 cos(위도)만큼 짧아진다 (37.15° ≈ 0.797)
  const square = projectStickerRoute(
    [
      [37.15, 127.07],
      [37.16, 127.08],
    ],
    { x: 0, y: 0, w: 1000, h: 1000 },
  );
  const ratio = square.width / square.height;
  const cos37 = Math.cos((37.155 * Math.PI) / 180);
  assert.ok(Math.abs(ratio - cos37) < 0.002, `ratio=${ratio} cos=${cos37}`);
  // 좌표상 북쪽(위도가 큰 점)이 화면 위(작은 y)에 온다
  assert.ok(square.points[1].y < square.points[0].y);

  // 일직선(한 축 스팬 0)도 무한대 없이 안전
  const line = projectStickerRoute(
    [
      [37.15, 127.07],
      [37.16, 127.07],
    ],
    box,
  );
  assert.ok(line && Number.isFinite(line.width) && Number.isFinite(line.height));
  assert.ok(line.height <= box.h + 0.01 && line.width === 0);
  const same = projectStickerRoute([[37.15, 127.07], [37.15, 127.07]], box);
  assert.ok(same && same.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
});
