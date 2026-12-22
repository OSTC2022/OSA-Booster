/**
 * 크루원(CrewOne) 공식 사이트 주소.
 *  · 대표 Production 주소: https://crewone.co.kr (www.crewone.co.kr → 308 리다이렉트)
 *  · Vercel 환경변수 NEXT_PUBLIC_SITE_URL 이 비어 있거나 예전 주소(crewhub.co.kr · crewhub-kr.vercel.app ·
 *    osa-booster.vercel.app)가 남아 있으면 공식 주소(crewone.co.kr)를 사용한다.
 *    (로컬 개발: 값이 http://localhost... 이면 그대로 사용)
 *  · 브랜드·도메인 정보는 lib/site-brand.ts 의 상수를 기준으로 쓴다.
 */
export const CREWONE_DOMAIN = "crewone.co.kr";
export const CREWONE_PRIMARY_SITE_URL = `https://${CREWONE_DOMAIN}`;

/** 예전 도메인·Vercel 기본 주소 — NEXT_PUBLIC_SITE_URL 에 남아 있어도 공식 주소로 교정한다 */
export const CREWONE_LEGACY_HOSTS = [
  "crewhub.co.kr",
  "crewhub-kr.vercel.app",
  "osa-booster.vercel.app",
] as const;

/* 예전 이름 호환 별칭 (다른 코드에서 CREWHUB_* 를 참조해도 동작하도록) */
export const CREWHUB_PRIMARY_SITE_URL = CREWONE_PRIMARY_SITE_URL;
export const CREWHUB_LEGACY_HOSTS = CREWONE_LEGACY_HOSTS;
export const CREWHUB_LEGACY_HOST = CREWONE_LEGACY_HOSTS[2];

export function resolveSiteUrl(raw: string | null | undefined = process.env.NEXT_PUBLIC_SITE_URL): string {
  const value = (raw ?? "").trim().replace(/\/+$/, "");
  if (!value) return CREWONE_PRIMARY_SITE_URL;
  if (CREWONE_LEGACY_HOSTS.some((host) => value.toLowerCase().includes(host))) return CREWONE_PRIMARY_SITE_URL;
  return value;
}
