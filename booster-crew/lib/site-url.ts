/**
 * 크루허브(CrewHub) 공식 사이트 주소.
 *  · 대표 Production 주소: https://crewhub.co.kr (www.crewhub.co.kr → 308 리다이렉트)
 *  · Vercel 환경변수 NEXT_PUBLIC_SITE_URL 이 비어 있거나 예전 주소(crewhub-kr.vercel.app · osa-booster.vercel.app)가
 *    남아 있으면 공식 주소를 사용한다. (로컬 개발: 값이 http://localhost... 이면 그대로 사용)
 */
export const CREWHUB_PRIMARY_SITE_URL = "https://crewhub.co.kr";
export const CREWHUB_LEGACY_HOSTS = ["crewhub-kr.vercel.app", "osa-booster.vercel.app"];
export const CREWHUB_LEGACY_HOST = CREWHUB_LEGACY_HOSTS[1];

export function resolveSiteUrl(raw: string | null | undefined = process.env.NEXT_PUBLIC_SITE_URL): string {
  const value = (raw ?? "").trim().replace(/\/+$/, "");
  if (!value) return CREWHUB_PRIMARY_SITE_URL;
  if (CREWHUB_LEGACY_HOSTS.some((host) => value.toLowerCase().includes(host))) return CREWHUB_PRIMARY_SITE_URL;
  return value;
}
