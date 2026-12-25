/**
 * lib/invite-links.ts 단위 테스트 (외부 의존성 0 — Node 내장 test runner + 타입 스트리핑)
 *   실행: node --experimental-strip-types --test scripts/invite-links.test.mjs   (booster-crew 폴더에서)
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  INVITE_COOKIE,
  INVITE_COOKIE_MAX_AGE,
  aggregateInviteEvents,
  cookieValueFromHeader,
  formatInviteConversionRate,
  inviteConversionRate,
  inviteLinkUrl,
  inviteSlugFromCookieHeader,
  isBotUserAgent,
  normalizeInvitePath,
  sanitizeInviteSlug,
} from "../lib/invite-links.ts";

test("?from= 슬러그는 소문자 변환 후 [a-z0-9_-]{1,40} 만 허용한다", () => {
  assert.equal(sanitizeInviteSlug("Instagram"), "instagram");
  assert.equal(sanitizeInviteSlug("  smoke-check  "), "smoke-check");
  assert.equal(sanitizeInviteSlug("crew_1-2"), "crew_1-2");
  assert.equal(sanitizeInviteSlug("a".repeat(40)), "a".repeat(40));

  assert.equal(sanitizeInviteSlug("a".repeat(41)), null);
  assert.equal(sanitizeInviteSlug(""), null);
  assert.equal(sanitizeInviteSlug("   "), null);
  assert.equal(sanitizeInviteSlug("한글슬러그"), null);
  assert.equal(sanitizeInviteSlug("bad slug"), null);
  assert.equal(sanitizeInviteSlug("bad<script>"), null);
  assert.equal(sanitizeInviteSlug("a/b"), null);
  assert.equal(sanitizeInviteSlug("https://evil.com"), null);
  assert.equal(sanitizeInviteSlug(null), null);
  assert.equal(sanitizeInviteSlug(undefined), null);
  assert.equal(sanitizeInviteSlug(123), null);
});

test("쿠키 상수 — 30일(2592000초) · 이름 crewone_from", () => {
  assert.equal(INVITE_COOKIE, "crewone_from");
  assert.equal(INVITE_COOKIE_MAX_AGE, 2592000);
});

test("Cookie 헤더에서 crewone_from 만 골라 읽고 슬러그를 정제한다", () => {
  const header = "crew_session=abc; crewone_from=Instagram; other=1";
  assert.equal(inviteSlugFromCookieHeader(header), "instagram");
  assert.equal(inviteSlugFromCookieHeader("crewone_from=smoke-check"), "smoke-check");
  assert.equal(inviteSlugFromCookieHeader("crewone_from=; crew_session=abc"), null);
  assert.equal(inviteSlugFromCookieHeader("crew_session=abc"), null);
  assert.equal(inviteSlugFromCookieHeader(""), null);
  assert.equal(inviteSlugFromCookieHeader(null), null);
  // 잘못된 값은 버린다
  assert.equal(inviteSlugFromCookieHeader("crewone_from=bad%20slug"), null);
  // 인코딩된 정상 값은 디코드해서 읽는다
  assert.equal(inviteSlugFromCookieHeader("crewone_from=camp%2D2027"), "camp-2027");
  // 다른 이름의 쿠키 원문 읽기
  assert.equal(cookieValueFromHeader("crewone_from_hit=smoke-check", "crewone_from_hit"), "smoke-check");
});

test("방문 경로는 '/' 로 시작하는 경로만, 쿼리·해시 제거 · 200자 제한", () => {
  assert.equal(normalizeInvitePath("/"), "/");
  assert.equal(normalizeInvitePath("/login?next=/admin"), "/login");
  assert.equal(normalizeInvitePath("/ranking#top"), "/ranking");
  assert.equal(normalizeInvitePath("login"), null);
  assert.equal(normalizeInvitePath("https://evil.com/"), null);
  assert.equal(normalizeInvitePath(""), null);
  assert.equal(normalizeInvitePath(null), null);
  assert.equal(normalizeInvitePath(`/${"x".repeat(300)}`).length, 200);
});

test("봇·크롤러·스크립트 UA 는 제외하고 실제 사람(카카오톡·네이버 인앱 포함)은 허용한다", () => {
  // 제외
  assert.equal(isBotUserAgent(""), true);
  assert.equal(isBotUserAgent(null), true);
  assert.equal(
    isBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"),
    true,
  );
  assert.equal(isBotUserAgent("Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)"), true);
  assert.equal(isBotUserAgent("facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"), true);
  assert.equal(isBotUserAgent("KakaoTalk-Scrap/1.0"), true);
  assert.equal(isBotUserAgent("TelegramBot (like TwitterBot)"), true);
  assert.equal(isBotUserAgent("curl/8.5.0"), true);
  assert.equal(isBotUserAgent("python-requests/2.32.3"), true);
  assert.equal(isBotUserAgent("Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)"), true);

  // 허용 — 실제 사람이 쓰는 인앱 브라우저
  assert.equal(
    isBotUserAgent(
      "Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 KAKAOTALK 11.2.5",
    ),
    false,
  );
  assert.equal(
    isBotUserAgent(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 NAVER(inapp; search; 1010; 12.3.0)",
    ),
    false,
  );
  assert.equal(
    isBotUserAgent(
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
    ),
    false,
  );
  assert.equal(
    isBotUserAgent(
      "Mozilla/5.0 (Linux; Android 13; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36",
    ),
    false,
  );
});

test("전환율 = 가입수 / 방문수 × 100 (소수 1자리), 방문 0이면 null → '—'", () => {
  assert.equal(inviteConversionRate(8, 2), 25);
  assert.equal(inviteConversionRate(3, 1), 33.3);
  assert.equal(inviteConversionRate(0, 0), null);
  assert.equal(inviteConversionRate(0, 3), null);
  assert.equal(formatInviteConversionRate(25), "25.0%");
  assert.equal(formatInviteConversionRate(33.3), "33.3%");
  assert.equal(formatInviteConversionRate(null), "—");
});

test("이벤트 행을 슬러그별로 집계 — 방문수 → 가입수 → 슬러그 순 정렬", () => {
  const rows = [
    { slug: "instagram", event_type: "visit", created_at: "2026-12-26T01:00:00+00:00" },
    { slug: "instagram", event_type: "visit", created_at: "2026-12-26T03:00:00+00:00" },
    { slug: "instagram", event_type: "signup", created_at: "2026-12-26T04:00:00+00:00" },
    { slug: "smoke-check", event_type: "visit", created_at: "2026-12-26T02:00:00+00:00" },
    { slug: "blog", event_type: "visit", created_at: "2026-12-26T00:00:00+00:00" },
    { slug: "blog", event_type: "visit", created_at: "2026-12-26T05:00:00+00:00" },
    { slug: "blog", event_type: "signup", created_at: "2026-12-26T06:00:00+00:00" },
    { slug: "blog", event_type: "signup", created_at: "2026-12-26T07:00:00+00:00" },
    // 잘못된 슬러그는 무시
    { slug: "BAD SLUG", event_type: "visit", created_at: "2026-12-26T00:00:00+00:00" },
  ];
  const stats = aggregateInviteEvents(rows);
  assert.deepEqual(
    stats.map((s) => [s.slug, s.visits, s.signups, s.conversionRate]),
    [
      ["blog", 2, 2, 100],
      ["instagram", 2, 1, 50],
      ["smoke-check", 1, 0, 0],
    ],
  );
  assert.equal(stats[0].lastVisitAt, "2026-12-26T05:00:00+00:00");
  assert.equal(stats[0].firstVisitAt, "2026-12-26T00:00:00+00:00");
  assert.equal(stats[2].lastVisitAt, "2026-12-26T02:00:00+00:00");
  assert.deepEqual(aggregateInviteEvents([]), []);
});

test("초대 링크 주소 형식", () => {
  assert.equal(inviteLinkUrl("instagram"), "https://crewone.co.kr/?from=instagram");
  assert.equal(inviteLinkUrl("smoke-check"), "https://crewone.co.kr/?from=smoke-check");
});
