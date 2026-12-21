import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // 빌드 머신 메모리 제한(4GB 컨테이너 등)에서 페이지 데이터 수집 워커가 OOM 나지 않게 1개 프로세스로 제한
  experimental: {
    cpus: 1,
    workerThreads: false,
  },
};

export default nextConfig;
