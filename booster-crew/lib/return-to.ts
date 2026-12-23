/**
 * 안전한 내부 복귀 경로 helper — "누른 곳 → 열린 화면 → ← 아이콘 → 원래 누른 곳"
 *  · 내부 상대 경로("/"로 시작, "//"·백슬래시·프로토콜 불가)만 허용한다.
 *  · /login·/api 등 복귀 대상으로 부적절한 경로는 fallback 으로 돌려보낸다.
 */
export function sanitizeReturnTo(raw: string | null | undefined, fallback = "/home"): string {
  if (!raw) return fallback;
  let value = raw.trim();
  try {
    value = decodeURIComponent(value);
  } catch {
    // malformed encoding — 그대로 검사
  }
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (value.includes("://") || value.startsWith("/login") || value.startsWith("/api") || value.startsWith("/logout")) {
    return fallback;
  }
  return value;
}

/**
 * `from` / `returnTo` 쿼리 파라미터 → 복귀 경로.
 *  · returnTo=/home 같은 상대 경로 우선
 *  · from=home | account | me 같은 짧은 출처 코드
 *  · 둘 다 없으면 null (클라이언트가 safe router.back() 사용)
 */
export function resolveReturnTo(opts: {
  from?: string | null;
  returnTo?: string | null;
  allowedFrom?: Record<string, string>;
}): string | null {
  const { from, returnTo, allowedFrom } = opts;
  if (returnTo) {
    const safe = sanitizeReturnTo(returnTo, "");
    if (safe) return safe;
  }
  const map: Record<string, string> = allowedFrom ?? {
    home: "/home",
    account: "/account",
    me: "/me",
    lounge: "/lounge?tab=crews",
    board: "/board",
    ranking: "/ranking",
    admin: "/admin",
  };
  const key = (from ?? "").trim().toLowerCase();
  if (key && map[key]) return map[key];
  return null;
}

/** 기존 링크 href 에 from 쿼리를 붙인다(이미 from 이 있으면 그대로) */
export function withFrom(href: string, from: string): string {
  if (!href.startsWith("/me")) return href;
  if (/[?&]from=/.test(href)) return href;
  return `${href}${href.includes("?") ? "&" : "?"}from=${encodeURIComponent(from)}`;
}
