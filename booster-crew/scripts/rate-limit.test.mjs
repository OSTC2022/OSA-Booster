/**
 * lib/rate-limit.ts 단위 테스트 (외부 의존성 0 — Node 내장 test runner + 타입 스트리핑)
 *   실행: node --test scripts/rate-limit.test.mjs   (booster-crew 폴더에서)
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_MAX_KEYS,
  MemoryRateLimitBackend,
  RATE_LIMIT_MESSAGE,
  RATE_LIMIT_POLICIES,
  checkRateLimit,
  enforceRateLimit,
  getClientIp,
  getRateLimitBackend,
  rateLimitResponse,
  resetRateLimits,
  setRateLimitBackend,
} from "../lib/rate-limit.ts";

const RULE = { limit: 3, windowMs: 10_000 };

test("한도 이내 요청은 허용되고 남은 횟수가 줄어든다", () => {
  const backend = new MemoryRateLimitBackend();
  const t0 = 1_000_000;
  const r1 = backend.consume("k", RULE, t0);
  const r2 = backend.consume("k", RULE, t0 + 100);
  const r3 = backend.consume("k", RULE, t0 + 200);
  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 2);
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 1);
  assert.equal(r3.allowed, true);
  assert.equal(r3.remaining, 0);
  assert.equal(r3.count, 3);
});

test("한도 초과 시 차단 + Retry-After(초) + resetAtMs 계산", () => {
  const backend = new MemoryRateLimitBackend();
  const t0 = 1_000_000;
  backend.consume("k", RULE, t0); // 가장 오래된 요청 → t0 + 10s 에 창 밖으로
  backend.consume("k", RULE, t0 + 1_000);
  backend.consume("k", RULE, t0 + 2_000);

  const denied = backend.consume("k", RULE, t0 + 2_500);
  assert.equal(denied.allowed, false);
  assert.equal(denied.remaining, 0);
  assert.equal(denied.limit, 3);
  assert.equal(denied.resetAtMs, t0 + 10_000);
  assert.equal(denied.retryAfterSec, Math.ceil((t0 + 10_000 - (t0 + 2_500)) / 1000)); // 8초
  assert.equal(denied.retryAfterSec, 8);

  // 차단된 요청은 새 기록으로 쌓이지 않는다 → 계속 차단이어도 창이 늘어나지 않음
  const deniedAgain = backend.consume("k", RULE, t0 + 3_000);
  assert.equal(deniedAgain.allowed, false);
  assert.equal(deniedAgain.retryAfterSec, 7);
});

test("슬라이딩 윈도 — 가장 오래된 요청이 창을 벗어나면 다시 허용된다", () => {
  const backend = new MemoryRateLimitBackend();
  const t0 = 5_000_000;
  backend.consume("k", RULE, t0);
  backend.consume("k", RULE, t0 + 1_000);
  backend.consume("k", RULE, t0 + 2_000);
  assert.equal(backend.consume("k", RULE, t0 + 9_999).allowed, false);
  // t0 요청이 창(10초)을 벗어난 정확히 그 시각에 한 자리 생긴다
  const after = backend.consume("k", RULE, t0 + 10_000);
  assert.equal(after.allowed, true);
  assert.equal(after.count, 3); // 남은 t0+1s, t0+2s + 방금 요청
  assert.equal(after.resetAtMs, t0 + 11_000);
  assert.equal(backend.consume("k", RULE, t0 + 10_001).allowed, false);
});

test("키가 다르면 카운트가 서로 독립적이다 (IP·버킷·scope 별로 따로 센다)", () => {
  const backend = new MemoryRateLimitBackend();
  const t0 = 9_000_000;
  for (let i = 0; i < 3; i += 1) backend.consume("a", RULE, t0);
  assert.equal(backend.consume("a", RULE, t0).allowed, false);
  const firstB = backend.consume("b", RULE, t0);
  assert.equal(firstB.allowed, true);
  assert.equal(firstB.count, 1);
  assert.equal(backend.size, 2);
});

test("Map 크기 상한 — 키가 아무리 많아도 maxKeys 를 넘지 않는다", () => {
  const backend = new MemoryRateLimitBackend({ maxKeys: 50, sweepEvery: 10 });
  const t0 = 2_000_000;
  for (let i = 0; i < 500; i += 1) {
    backend.consume(`ip-${i}`, RULE, t0 + i);
    assert.ok(backend.size <= 50, `size=${backend.size} at i=${i}`);
  }
  assert.equal(backend.size, 50);
  // 최근에 쓴 키는 남아 있고, 가장 먼저 청소된 키는 새 슬롯으로 다시 시작한다
  assert.equal(backend.consume("ip-499", RULE, t0 + 600).allowed, true);
});

test("만료된 키는 주기 청소로 정리된다 (메모리 누수 방지)", () => {
  const backend = new MemoryRateLimitBackend({ maxKeys: 100, sweepEvery: 5 });
  const t0 = 3_000_000;
  for (let i = 0; i < 20; i += 1) backend.consume(`old-${i}`, RULE, t0);
  assert.equal(backend.size, 20);
  // 창(10초)이 지난 뒤 새 요청이 5번 들어오면 sweep 주기 도달 → 옛 키 전부 정리
  for (let i = 0; i < 5; i += 1) backend.consume(`new-${i}`, RULE, t0 + 20_000 + i);
  assert.ok(backend.size <= 5, `size=${backend.size}`);
});

test("reset() 으로 모든 카운트가 초기화된다", () => {
  const backend = new MemoryRateLimitBackend();
  for (let i = 0; i < 3; i += 1) backend.consume("k", RULE, 1_000);
  assert.equal(backend.consume("k", RULE, 1_000).allowed, false);
  backend.reset();
  assert.equal(backend.size, 0);
  assert.equal(backend.consume("k", RULE, 1_000).allowed, true);
});

test("getClientIp — Vercel 신뢰 헤더 우선순위", () => {
  const withVercel = new Request("https://crewone.co.kr/api/auth/login", {
    headers: { "x-vercel-forwarded-for": "203.0.113.7, 10.0.0.1", "x-real-ip": "198.51.100.2", "x-forwarded-for": "192.0.2.9" },
  });
  assert.equal(getClientIp(withVercel), "203.0.113.7");
  const withReal = new Request("https://crewone.co.kr/", { headers: { "x-real-ip": "198.51.100.2", "x-forwarded-for": "192.0.2.9" } });
  assert.equal(getClientIp(withReal), "198.51.100.2");
  const withXff = new Request("https://crewone.co.kr/", { headers: { "x-forwarded-for": "192.0.2.9, 10.0.0.1" } });
  assert.equal(getClientIp(withXff), "192.0.2.9");
  assert.equal(getClientIp(new Request("https://crewone.co.kr/")), "unknown");
});

test("enforceRateLimit — 한도 이내 null, 초과 시 429 + Retry-After + 한국어 JSON", async () => {
  resetRateLimits();
  try {
    const req = new Request("https://crewone.co.kr/api/auth/login", {
      method: "POST",
      headers: { "x-vercel-forwarded-for": "203.0.113.50" },
    });
    const limit = RATE_LIMIT_POLICIES["auth:login"].limit;
    for (let i = 0; i < limit; i += 1) {
      assert.equal(await enforceRateLimit(req, "auth:login"), null, `i=${i}`);
    }
    const blocked = await enforceRateLimit(req, "auth:login");
    assert.ok(blocked, "한도 초과 시 429 Response 반환");
    assert.equal(blocked.status, 429);
    const retryAfter = Number(blocked.headers.get("retry-after"));
    assert.ok(Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 60, `Retry-After=${retryAfter}`);
    assert.equal(blocked.headers.get("x-ratelimit-limit"), String(limit));
    assert.equal(blocked.headers.get("x-ratelimit-remaining"), "0");
    assert.equal(blocked.headers.get("cache-control"), "no-store");
    const body = await blocked.json();
    assert.equal(body.ok, false);
    assert.equal(body.error, RATE_LIMIT_MESSAGE);
    assert.equal(body.error, "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.");
    assert.equal(body.retryAfter, retryAfter);

    // 다른 IP 는 막히지 않는다
    const otherIp = new Request("https://crewone.co.kr/api/auth/login", {
      method: "POST",
      headers: { "x-vercel-forwarded-for": "203.0.113.51" },
    });
    assert.equal(await enforceRateLimit(otherIp, "auth:login"), null);
  } finally {
    resetRateLimits();
  }
});

test("scope 를 주면 같은 IP라도 방(scope)별로 따로 센다", async () => {
  resetRateLimits();
  try {
    const req = new Request("https://crewone.co.kr/api/live/room-a/cheers", {
      method: "POST",
      headers: { "x-vercel-forwarded-for": "203.0.113.60" },
    });
    const limit = RATE_LIMIT_POLICIES["live:cheer"].limit;
    for (let i = 0; i < limit; i += 1) {
      assert.equal(await enforceRateLimit(req, "live:cheer", { scope: "room-a" }), null);
    }
    assert.ok(await enforceRateLimit(req, "live:cheer", { scope: "room-a" }));
    assert.equal(await enforceRateLimit(req, "live:cheer", { scope: "room-b" }), null);
  } finally {
    resetRateLimits();
  }
});

test("setRateLimitBackend 로 어댑터를 갈아끼울 수 있다 (Upstash Redis 교체 지점)", async () => {
  const calls = [];
  const fakeRedis = {
    consume(key, rule, nowMs) {
      calls.push({ key, rule, nowMs });
      return { allowed: true, limit: rule.limit, count: 1, remaining: rule.limit - 1, retryAfterSec: 0, resetAtMs: nowMs + rule.windowMs };
    },
    reset() {},
  };
  const previous = getRateLimitBackend();
  try {
    setRateLimitBackend(fakeRedis);
    const req = new Request("https://crewone.co.kr/api/auth/login", {
      method: "POST",
      headers: { "x-vercel-forwarded-for": "203.0.113.70" },
    });
    assert.equal(await enforceRateLimit(req, "auth:login"), null);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].key, "auth:login:203.0.113.70");
    assert.deepEqual(calls[0].rule, RATE_LIMIT_POLICIES["auth:login"]);
  } finally {
    setRateLimitBackend(previous);
    resetRateLimits();
  }
});

test("정책 표 — 인증 민감 API·공개 쓰기 한도가 의도한 범위 안이다", () => {
  assert.equal(RATE_LIMIT_POLICIES["auth:login"].limit, 20);
  assert.equal(RATE_LIMIT_POLICIES["auth:signup"].limit, 10);
  assert.equal(RATE_LIMIT_POLICIES["auth:forgot-password"].limit, 5);
  assert.equal(RATE_LIMIT_POLICIES["auth:send-email-code"].limit, 5);
  assert.equal(RATE_LIMIT_POLICIES["auth:verify-email-code"].limit, 10);
  assert.equal(RATE_LIMIT_POLICIES["auth:reset-password"].limit, 10);
  assert.ok(RATE_LIMIT_POLICIES["live:cheer"].limit >= 20 && RATE_LIMIT_POLICIES["live:cheer"].limit <= 30);
  for (const [name, rule] of Object.entries(RATE_LIMIT_POLICIES)) {
    assert.equal(rule.windowMs, 60_000, `${name} window`);
    assert.ok(rule.limit >= 5 && rule.limit <= 30, `${name} limit=${rule.limit}`);
  }
  assert.equal(DEFAULT_MAX_KEYS, 5_000);
  // rateLimitResponse 단독 호출도 헤더 계약을 지킨다
  const res = rateLimitResponse({ allowed: false, limit: 20, count: 20, remaining: 0, retryAfterSec: 12, resetAtMs: 1_700_000_000_000 });
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), "12");
  assert.equal(res.headers.get("x-ratelimit-reset"), "1700000000");
  assert.equal(res.headers.get("x-ratelimit-limit"), "20");
});
