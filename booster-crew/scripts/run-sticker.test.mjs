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
  STICKER_NO_SPLIT_MESSAGE,
  STICKER_NO_SPLIT_TITLE,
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
  formatStickerClock,
  formatStickerDateDot,
  formatStickerKm,
  formatStickerPace,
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

test("템플릿 7종이 계획서 순서 그대로이고 브랜드는 CREWONE (타사 로고 없음)", () => {
  assert.deepEqual(
    STICKER_TEMPLATES.map((t) => t.id),
    ["vertical", "minimalBar", "heroNumber", "withHr", "recordCard", "kmSplits", "lapSplits"],
  );
  assert.equal(STICKER_TEMPLATES.length, 7);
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
