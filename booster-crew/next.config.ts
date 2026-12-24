import type { NextConfig } from "next";

/**
 * 0원 HTTP 보안 헤더 (모든 경로)
 *  · CSP 는 넣지 않는다 — Supabase 이미지·OpenStreetMap 타일·Google Fonts·카카오 인앱·인스타 등
 *    외부 리소스가 많아 무리하게 막으면 화면이 깨질 위험이 크다.
 *  · Permissions-Policy: 카메라·마이크는 쓰지 않고, 위치는 휴대폰 GPS 라이브 추적 확장 여지가 있어
 *    geolocation=(self) 로 우리 도메인만 허용한다.
 */
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // 빌드 머신 메모리 제한(4GB 컨테이너 등)에서 페이지 데이터 수집 워커가 OOM 나지 않게 1개 프로세스로 제한
  experimental: {
    cpus: 1,
    workerThreads: false,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: SECURITY_HEADERS,
      },
      {
        // 서비스 워커(웹 푸시)는 새 버전이 즉시 반영되도록 항상 재검증 — CDN·브라우저에 오래 캐시 금지
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;
