/**
 * lib/crew-rsvp.ts 단위 테스트 (외부 의존성 0 — Node 내장 test runner + 타입 스트리핑)
 *   실행: node --experimental-strip-types --test scripts/crew-rsvp.test.mjs   (booster-crew 폴더에서)
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  GUEST_KEY_HEADER,
  GUEST_KEY_STORAGE,
  RSVP_NICKNAME_MAX,
  RSVP_WEEK_DAYS,
  isGuestKeyFormat,
  isRsvpTargetType,
  normalizeNicknameKey,
  rsvpItemKey,
  rsvpWeekRange,
  validateRsvpNickname,
} from "../lib/crew-rsvp.ts";

test("이름(닉네임)은 공백을 정리하고 1~20자만 허용한다", () => {
  const ok = validateRsvpNickname("  초코   러너 ");
  assert.equal(ok.ok, true);
  assert.equal(ok.value, "초코 러너");

  assert.equal(validateRsvpNickname("").ok, false);
  assert.equal(validateRsvpNickname("   ").ok, false);
  assert.equal(validateRsvpNickname(123).ok, false);
  assert.equal(validateRsvpNickname("가".repeat(RSVP_NICKNAME_MAX)).ok, true);
  assert.equal(validateRsvpNickname("가".repeat(RSVP_NICKNAME_MAX + 1)).ok, false);
});

test("전화번호·이메일·URL 처럼 보이는 입력은 개인정보가 남지 않도록 거절한다", () => {
  assert.equal(validateRsvpNickname("010-1234-5678").ok, false);
  assert.equal(validateRsvpNickname("01012345678").ok, false);
  assert.equal(validateRsvpNickname("러너 010 1234 5678").ok, false);
  assert.equal(validateRsvpNickname("runner@example.com").ok, false);
  assert.equal(validateRsvpNickname("https://crewone.co.kr").ok, false);
  // 평범한 닉네임은 숫자가 섞여도 통과
  assert.equal(validateRsvpNickname("5k페이스").ok, true);
  assert.equal(validateRsvpNickname("러너7").ok, true);
});

test("닉네임 중복 방지 키는 소문자·공백 정리 기준으로 같아진다", () => {
  assert.equal(normalizeNicknameKey("  Runner  Kim "), "runner kim");
  assert.equal(normalizeNicknameKey("RUNNER KIM"), normalizeNicknameKey("runner kim"));
});

test("참여 체크 대상 키와 타입 검사", () => {
  assert.equal(rsvpItemKey("event", "e1", "2026-12-25"), "event:e1:2026-12-25");
  assert.equal(rsvpItemKey("regular", "r1", "2026-12-26"), "regular:r1:2026-12-26");
  assert.equal(isRsvpTargetType("event"), true);
  assert.equal(isRsvpTargetType("regular"), true);
  assert.equal(isRsvpTargetType("race"), false);
});

test("브라우저 확인 키 형식은 16~80자 URL-safe 문자열만 허용한다", () => {
  assert.equal(isGuestKeyFormat("Abcdefghijklmnop1234"), true);
  assert.equal(isGuestKeyFormat("short"), false);
  assert.equal(isGuestKeyFormat("has space inside 123456"), false);
  assert.equal(isGuestKeyFormat(null), false);
  assert.equal(GUEST_KEY_HEADER, "x-crewone-guest-key");
  assert.equal(GUEST_KEY_STORAGE, "crewone.guestKey");
});

test("이번 주 참여 체크 범위는 오늘부터 7일(월 경계 포함)", () => {
  assert.equal(RSVP_WEEK_DAYS, 7);
  assert.deepEqual(rsvpWeekRange("2026-12-25"), { from: "2026-12-25", to: "2026-12-31" });
  assert.deepEqual(rsvpWeekRange("2026-12-28"), { from: "2026-12-28", to: "2027-01-03" });
  assert.deepEqual(rsvpWeekRange("2027-02-26"), { from: "2027-02-26", to: "2027-03-04" });
});
