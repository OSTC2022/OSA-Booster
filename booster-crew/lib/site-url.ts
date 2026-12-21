/**
 * 크루허브 공식 사이트 주소.
 *  · 새 대표 주소는 https://crewhub-kr.vercel.app (osa-booster.vercel.app 도 계속 열립니다)
 *  · Vercel 환경변수 NEXT_PUBLIC_SITE_URL 이 비어 있거나 예전 osa-booster 주소가 남아 있으면
 *    새 크루허브 주소를 사용한다. (로컬 개발: 값이 http://localhost... 이면 그대로 사용)
 */
export const CREWHUB_PRIMARY_SITE_URL = "https://crewhub-kr.vercel.app";
export const CREWHUB_LEGACY_HOST = "osa-booster.vercel.app";

export function resolveSiteUrl(raw: string | null | undefined = process.env.NEXT_PUBLIC_SITE_URL): string {
  const value = (raw ?? "").trim().replace(/\/+$/, "");
  if (!value) return CREWHUB_PRIMARY_SITE_URL;
  if (value.toLowerCase().includes(CREWHUB_LEGACY_HOST)) return CREWHUB_PRIMARY_SITE_URL;
  return value;
}
