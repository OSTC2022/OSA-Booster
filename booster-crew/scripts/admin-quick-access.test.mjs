/**
 * lib/admin-quick-access.ts 단위 테스트 (외부 의존성 0 — Node 내장 test runner + 타입 스트리핑)
 *   실행: node --experimental-strip-types --test scripts/admin-quick-access.test.mjs   (booster-crew 폴더에서)
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  EMPTY_QUICK_SUMMARY,
  QUICK_MEMBER_MAX_LIMIT,
  QUICK_MEMBER_PAGE_SIZE,
  buildQuickSummary,
  calcQuickAge,
  formatQuickBirth,
  formatQuickPhone,
  normalizeQuickMemberPaging,
  normalizeQuickPhone,
  normalizeQuickSearchQuery,
  quickActivityLabel,
  quickCrewRoleLabel,
  quickGenderLabel,
  quickJoinStatusLabel,
  quickSourceLabel,
  validateQuickMemberUpdate,
} from "../lib/admin-quick-access.ts";

test("요약 배지 — 승인 대기 인원 = 가입 신청 + 추가 크루 신청, 개설 대기 크루는 별도", () => {
  assert.deepEqual(EMPTY_QUICK_SUMMARY, {
    pendingMemberCount: 0,
    pendingApplicationCount: 0,
    pendingCrewCount: 0,
    pendingCount: 0,
  });
  assert.deepEqual(buildQuickSummary(3, 2, 1), {
    pendingMemberCount: 3,
    pendingApplicationCount: 2,
    pendingCrewCount: 1,
    pendingCount: 5,
  });
  // 음수·비숫자는 0 으로 방어
  assert.deepEqual(buildQuickSummary(-3, Number.NaN, "2"), {
    pendingMemberCount: 0,
    pendingApplicationCount: 0,
    pendingCrewCount: 2,
    pendingCount: 0,
  });
});

test("검색어 정제 — 공백·제한 길이·PostgREST or 필터 문자 제거", () => {
  assert.equal(normalizeQuickSearchQuery("  조용규  "), "조용규");
  assert.equal(normalizeQuickSearchQuery("R2R"), "R2R");
  assert.equal(normalizeQuickSearchQuery("울산 러닝클래스"), "울산 러닝클래스");
  assert.equal(normalizeQuickSearchQuery("a,b(c)%d"), "a b c d");
  assert.equal(normalizeQuickSearchQuery("x".repeat(100)).length, 60);
  assert.equal(normalizeQuickSearchQuery(null), "");
  assert.equal(normalizeQuickSearchQuery(undefined), "");
});

test("회원 목록 페이징 정제 — 기본 200명 · 최대 500명 · 없음/음수/비숫자는 기본값", () => {
  assert.equal(QUICK_MEMBER_PAGE_SIZE, 200);
  assert.equal(QUICK_MEMBER_MAX_LIMIT, 500);
  assert.deepEqual(normalizeQuickMemberPaging(undefined, undefined), { limit: 200, offset: 0 });
  assert.deepEqual(normalizeQuickMemberPaging(null, null), { limit: 200, offset: 0 });
  assert.deepEqual(normalizeQuickMemberPaging("", ""), { limit: 200, offset: 0 });
  assert.deepEqual(normalizeQuickMemberPaging("50", "10"), { limit: 50, offset: 10 });
  assert.deepEqual(normalizeQuickMemberPaging("9999", "-5"), { limit: 500, offset: 0 });
  assert.deepEqual(normalizeQuickMemberPaging("abc", "xyz"), { limit: 200, offset: 0 });
  assert.deepEqual(normalizeQuickMemberPaging(0, 12), { limit: 200, offset: 12 });
  assert.deepEqual(normalizeQuickMemberPaging(12.9, 3.7), { limit: 12, offset: 3 });
});

test("전화번호 정규화·표시", () => {
  assert.equal(normalizeQuickPhone("010-1234-5678"), "01012345678");
  assert.equal(normalizeQuickPhone("+82 10-1234-5678"), "01012345678");
  assert.equal(normalizeQuickPhone("1012345678"), "01012345678");
  assert.equal(formatQuickPhone("01012345678"), "010-1234-5678");
  assert.equal(formatQuickPhone("021234567"), "02-123-4567");
  assert.equal(formatQuickPhone(""), "");
});

test("만 나이 계산 — 생년월일 6자리 + 성별 1자리(세기 구분), 생일 전후", () => {
  // 1986-12-13 남(1) — 2026-12-26 기준 아직 생일 지남 → 40세
  assert.equal(calcQuickAge("861213", "1", "2026-12-26"), 40);
  // 생일 전날
  assert.equal(calcQuickAge("861213", "1", "2026-12-12"), 39);
  // 2000년대(3·4) — 2001-03-05 여(4) → 2026-03-05 만 25세
  assert.equal(calcQuickAge("010305", "4", "2026-03-05"), 25);
  // 성별 자리 없으면 올해 연도 기준 세기 추정
  assert.equal(calcQuickAge("050101", null, "2026-12-26"), 21);
  // 잘못된 값
  assert.equal(calcQuickAge("", "1", "2026-12-26"), null);
  assert.equal(calcQuickAge("abcdef", "1", "2026-12-26"), null);
  assert.equal(calcQuickAge("999999", "1", "2026-12-26"), null);
  assert.equal(calcQuickAge("861213", "1", ""), null);
});

test("생년월일·성별 표시", () => {
  assert.equal(quickGenderLabel("1"), "남성");
  assert.equal(quickGenderLabel("2"), "여성");
  assert.equal(quickGenderLabel("3"), "남성");
  assert.equal(quickGenderLabel("4"), "여성");
  assert.equal(quickGenderLabel(""), "");
  assert.equal(formatQuickBirth("861213", "1"), "1986.12.13 (남성)");
  assert.equal(formatQuickBirth("010305", "4"), "2001.03.05 (여성)");
  assert.equal(formatQuickBirth("", "1"), "");
});

test("라벨 헬퍼 — 가입 상태 · 크루 역할 · 활동 · 기록 출처", () => {
  assert.equal(quickJoinStatusLabel("pending"), "승인 대기");
  assert.equal(quickJoinStatusLabel("approved"), "승인됨");
  assert.equal(quickJoinStatusLabel("rejected"), "거절됨");
  assert.equal(quickJoinStatusLabel(null), "-");
  assert.equal(quickCrewRoleLabel("owner"), "크루장");
  assert.equal(quickCrewRoleLabel("manager"), "운영진");
  assert.equal(quickCrewRoleLabel("member"), "크루원");
  assert.equal(quickActivityLabel("TREADMILL_RUN"), "트레드밀");
  assert.equal(quickActivityLabel("UNKNOWN"), "러닝");
  assert.equal(quickSourceLabel("garmin"), "가민");
});

const baseTarget = {
  id: "m1",
  name: "조용규",
  phone: "01068881088",
  email: "choyong1088@naver.com",
  address: "경기 오산시",
  bio: null,
  pb_5k: "20:00",
  pb_10k: null,
  pb_half: null,
  pb_full: null,
  crew_role: "member",
  join_status: "pending",
  platform_role: "member",
};

test("인라인 수정 검증 — 바뀐 항목만 patch 로, 화이트리스트 밖은 무시", () => {
  // 전부 기존 값과 같으면 변경 없음 오류
  const same = validateQuickMemberUpdate(
    {
      name: "조용규",
      phone: "010-6888-1088",
      email: "CHOYONG1088@naver.com",
      address: "경기 오산시",
      bio: "",
      pb5k: "20:00",
    },
    baseTarget,
  );
  assert.equal(same.ok, false);
  assert.equal(same.error, "변경된 내용이 없습니다.");

  // 이름·전화·이메일·주소·소개·PB 변경
  const changed = validateQuickMemberUpdate(
    {
      name: " 조용규2 ",
      phone: "010-1234-5678",
      email: "new@example.com",
      address: "",
      bio: "  운영 메모  ",
      pb5k: "",
      pb10k: "41:00",
      crewRole: "manager",
      joinStatus: "approved",
      // 화이트리스트 밖 키는 무시된다
      platformRole: "admin",
      password_hash: "x",
    },
    baseTarget,
  );
  assert.equal(changed.ok, true);
  assert.deepEqual(changed.patch, {
    name: "조용규2",
    phone: "01012345678",
    email: "new@example.com",
    address: null,
    bio: "운영 메모",
    pb_5k: null,
    pb_10k: "41:00",
    crew_role: "manager",
    join_status: "approved",
  });
  assert.equal("platformRole" in changed.patch, false);
  assert.equal("password_hash" in changed.patch, false);
});

test("인라인 수정 검증 — 입력 규칙 오류", () => {
  assert.equal(validateQuickMemberUpdate({ name: " " }, baseTarget).error, "이름을 입력해 주세요.");
  assert.equal(validateQuickMemberUpdate({ name: "김" }, baseTarget).error, "이름은 2~30자로 입력해 주세요.");
  assert.equal(validateQuickMemberUpdate({ name: "가".repeat(31) }, baseTarget).error, "이름은 2~30자로 입력해 주세요.");
  assert.equal(validateQuickMemberUpdate({ phone: "12345" }, baseTarget).error, "전화번호를 정확히 입력해 주세요.");
  assert.equal(validateQuickMemberUpdate({ email: "not-an-email" }, baseTarget).error, "이메일 형식을 확인해 주세요.");
  assert.equal(validateQuickMemberUpdate({ crewRole: "owner" }, baseTarget).error, "크루 역할은 크루원 또는 운영진으로만 바꿀 수 있습니다.");
  assert.equal(validateQuickMemberUpdate({ joinStatus: "banned" }, baseTarget).error, "가입 상태 값이 올바르지 않습니다.");
  // 이메일 비우면 null 로 저장
  const cleared = validateQuickMemberUpdate({ email: "  " }, baseTarget);
  assert.equal(cleared.ok, true);
  assert.equal(cleared.patch.email, null);
});

test("인라인 수정 검증 — 총관리자·크루장 보호", () => {
  const admin = { ...baseTarget, platform_role: "admin", join_status: "approved", crew_role: "owner" };
  assert.equal(
    validateQuickMemberUpdate({ crewRole: "manager" }, admin).error,
    "총관리자 계정은 크루 역할을 바꿀 수 없습니다.",
  );
  assert.equal(
    validateQuickMemberUpdate({ joinStatus: "pending" }, admin).error,
    "총관리자 계정은 가입 상태를 바꿀 수 없습니다.",
  );
  // 총관리자도 기본 정보(이름 등)는 수정 가능
  const adminName = validateQuickMemberUpdate({ name: "새 이름" }, admin);
  assert.equal(adminName.ok, true);
  assert.deepEqual(adminName.patch, { name: "새 이름" });

  const owner = { ...baseTarget, crew_role: "owner", join_status: "approved" };
  assert.equal(
    validateQuickMemberUpdate({ crewRole: "manager" }, owner).error,
    "크루장 역할은 기존 회원 관리(크루장 지정)에서만 변경할 수 있습니다.",
  );
  assert.equal(
    validateQuickMemberUpdate({ joinStatus: "rejected" }, owner).error,
    "크루장의 가입 상태는 바꿀 수 없습니다.",
  );
});
