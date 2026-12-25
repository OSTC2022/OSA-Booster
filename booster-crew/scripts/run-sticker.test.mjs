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
  STICKER_TEMPLATES,
  STICKER_TEXT_THEMES,
  STICKER_WIDTH,
  buildStickerRecord,
  buildStickerViewModel,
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
  assert.equal(
    STICKER_NO_SPLIT_MESSAGE,
    "이 기록엔 구간/랩 상세 데이터가 없어요 (가민 activityDetails 수신 시 자동 활성화)",
  );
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
