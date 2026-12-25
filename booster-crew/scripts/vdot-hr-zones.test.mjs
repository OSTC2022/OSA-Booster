/**
 * lib/vdot-hr-zones.ts 단위 테스트 (외부 의존성 0 — Node 내장 test runner + 타입 스트리핑)
 *   실행: node --test scripts/vdot-hr-zones.test.mjs   (booster-crew 폴더에서)
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_HR_MAX,
  buildHrZones,
  buildLactateCurve,
  buildLtRanges,
  buildThresholdSession,
  clampHrMax,
  computeRunIntensity,
  estimateZoneLabel,
  formatPaceMinSec,
  formatPaceRange,
  isValidHrRest,
  karvonenActive,
  lactateAtPct,
} from "../lib/vdot-hr-zones.ts";

test("HRmax 175 기본 구간은 스크린샷과 같다 (96~114 … 166~175)", () => {
  const zones = buildHrZones({ hrMax: DEFAULT_HR_MAX });
  const pairs = zones.map((z) => [z.key, z.low, z.high]);
  assert.deepEqual(pairs, [
    ["z1", 96, 114],
    ["z2", 114, 131],
    ["z3", 131, 144],
    ["subThreshold", 144, 154],
    ["threshold", 154, 161],
    ["race10k", 161, 166],
    ["vo2max", 166, 175],
  ]);
});

test("HRmax 를 바꾸면 7개 구간이 즉시 다시 계산된다", () => {
  const zones = buildHrZones({ hrMax: 190 });
  assert.equal(zones[0].low, Math.round((190 * 55) / 100));
  assert.equal(zones[6].high, 190);
  assert.ok(zones.every((z) => z.low < z.high));
  // 경계는 이어진다
  for (let i = 0; i < zones.length - 1; i += 1) assert.equal(zones[i].high, zones[i + 1].low);
});

test("clampHrMax 는 140~210 범위로 제한한다", () => {
  assert.equal(clampHrMax(100), 140);
  assert.equal(clampHrMax(999), 210);
  assert.equal(clampHrMax(Number.NaN), DEFAULT_HR_MAX);
});

test("121 bpm / HRmax 175 → 69.1%, 저강도 유산소 훈련 영역으로 추정", () => {
  const r = computeRunIntensity({ avgHr: 121, hrMax: 175 });
  assert.ok(r);
  assert.equal(r.percent, 69.1);
  assert.equal(r.mode, "hrmax");
  assert.equal(estimateZoneLabel(r.clamped), "저강도 유산소 훈련 영역으로 추정");
});

test("평균 심박수가 없으면 강도 계산은 null", () => {
  assert.equal(computeRunIntensity({ avgHr: null, hrMax: 175 }), null);
});

test("추정 LT1 은 131~144, LT2 는 154~161 (HRmax 175)", () => {
  const lt = buildLtRanges({ hrMax: 175 });
  assert.deepEqual(lt.lt1, { low: 131, high: 144 });
  assert.deepEqual(lt.lt2, { low: 154, high: 161 });
});

test("안정시 심박수 입력 + 카르보넨 토글 → %HRR 기준으로 바뀐다", () => {
  assert.equal(isValidHrRest(50, 175), true);
  assert.equal(isValidHrRest(20, 175), false);
  assert.equal(isValidHrRest(160, 175), false);
  assert.equal(karvonenActive(175, null, true), false);
  assert.equal(karvonenActive(175, 50, true), true);

  const zMax = buildHrZones({ hrMax: 175 });
  const zHrr = buildHrZones({ hrMax: 175, hrRest: 50, useKarvonen: true });
  // Z2 65~75%: 50 + 125*0.65 = 131.25 → 131 / 50 + 125*0.75 = 143.75 → 144
  assert.equal(zHrr[1].low, 131);
  assert.equal(zHrr[1].high, 144);
  assert.ok(zHrr[1].low > zMax[1].low, "카르보넨 구간은 같은 비율에서 더 높은 bpm");

  // 카르보넨 강도: (121-50)/(175-50) = 56.8%
  const r = computeRunIntensity({ avgHr: 121, hrMax: 175, hrRest: 50, useKarvonen: true });
  assert.ok(r);
  assert.equal(r.mode, "hrr");
  assert.equal(r.percent, 56.8);
});

test("Sub-Threshold 12분 × 3 세션 — 워밍업·세트·회복·쿨다운과 합계 65분 / 본훈련 36분", () => {
  const s = buildThresholdSession({ hrMax: 175, sets: 3 });
  assert.equal(s.title, "Sub-Threshold 12분 × 3");
  assert.deepEqual(
    s.blocks.map((b) => [b.name, b.minutes]),
    [
      ["워밍업", 15],
      ["1세트", 12],
      ["회복 조깅", 2],
      ["2세트", 12],
      ["회복 조깅", 2],
      ["3세트", 12],
      ["쿨다운", 10],
    ],
  );
  assert.deepEqual(
    s.blocks.filter((b) => b.name.endsWith("세트")).map((b) => b.detail),
    ["145~150 bpm", "148~153 bpm", "150~155 bpm"],
  );
  assert.equal(s.totalMinutes, 65);
  assert.equal(s.mainMinutes, 36);
});

test("세트 수 2/4 토글 — 합계 시간과 세트 목표 심박이 함께 바뀐다", () => {
  const s2 = buildThresholdSession({ hrMax: 175, sets: 2 });
  assert.equal(s2.blocks.length, 5);
  assert.equal(s2.totalMinutes, 15 + 24 + 2 + 10);
  assert.equal(s2.mainMinutes, 24);

  const s4 = buildThresholdSession({ hrMax: 175, sets: 4 });
  assert.equal(s4.blocks.length, 9);
  assert.equal(s4.totalMinutes, 15 + 48 + 6 + 10);
  assert.equal(s4.mainMinutes, 48);
  const set4 = s4.blocks.find((b) => b.name === "4세트");
  assert.equal(set4.detail, "153~158 bpm");
});

test("HRmax 를 바꾸면 세션 목표 심박도 자동 스케일링된다", () => {
  const s = buildThresholdSession({ hrMax: 190, sets: 3 });
  const set1 = s.blocks.find((b) => b.name === "1세트");
  assert.equal(set1.detail, `${Math.round((190 * 82.8) / 100)}~${Math.round((190 * 85.8) / 100)} bpm`);
  assert.notEqual(set1.detail, "145~150 bpm");
});

test("젖산 예시 곡선 — LT1 부근 ~1.9, LT2 부근 ~4.2, 100% ~12.5 mmol/L", () => {
  assert.ok(Math.abs(lactateAtPct(78.5) - 1.9) < 0.1);
  assert.ok(Math.abs(lactateAtPct(90) - 4.2) < 0.15);
  assert.ok(Math.abs(lactateAtPct(100) - 12.5) < 0.01);
  const curve = buildLactateCurve(1);
  assert.equal(curve.length, 51);
  assert.equal(curve[0].pct, 50);
  assert.equal(curve[curve.length - 1].pct, 100);
});

test("페이스 표기", () => {
  assert.equal(formatPaceMinSec(277), "4'37\"");
  assert.equal(formatPaceRange(250, 295), "4'10\"~4'55\"");
});
