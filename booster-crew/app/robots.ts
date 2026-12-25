import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site-brand";

/** 검색엔진별 공통 크롤링 제외 경로 — API·관리자·계정 설정은 색인하지 않는다 (공유 토큰 링크 /cal/ 포함) */
const DISALLOW = ["/api/", "/admin/", "/account/", "/cal/"];

/**
 * robots.txt — 네이버 검색 로봇(Yeti) · Googlebot 등 모든 검색엔진 허용
 *  · 네이버는 Yeti 외에 구형 NaverBot UA 도 함께 쓰므로 둘 다 명시한다.
 *  · sitemap.xml · host(대표 도메인) 를 함께 알려 준다.
 */
export default function robots(): MetadataRoute.Robots {
  const allowAll = { allow: "/", disallow: DISALLOW };
  return {
    rules: [
      { userAgent: "*", ...allowAll },
      { userAgent: "Yeti", ...allowAll },
      { userAgent: "NaverBot", ...allowAll },
      { userAgent: "Googlebot", ...allowAll },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
