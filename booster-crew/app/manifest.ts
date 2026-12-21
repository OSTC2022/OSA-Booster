import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "크루허브 CrewHub",
    short_name: "CrewHub",
    description: "가민 자동 연동부터 크루방·주간 훈련표·대회 일정까지, 전국 러닝 크루가 모이는 크루허브",
    lang: "ko",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png?v=7", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png?v=7", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512-maskable.png?v=7", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
