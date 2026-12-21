import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Noto_Sans_KR } from "next/font/google";

import { resolveSiteUrl } from "@/lib/site-url";
import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

const notoSansKr = Noto_Sans_KR({
  subsets: ["latin"],
  weight: ["400", "500", "700", "800"],
  variable: "--font-noto-sans-kr",
  display: "swap",
});

const SITE_URL = resolveSiteUrl();
const SITE_TITLE = "전국 러닝 크루가 모이는 크루허브";
const SITE_DESCRIPTION =
  "전국 러닝 크루가 모이는 크루허브 — 가민 자동 연동, 크루방, 전체 광장, 주간 훈련표, 대회 일정까지 한 곳에서 크루를 운영하고 함께 달려요.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: "%s · 크루허브",
  },
  description: SITE_DESCRIPTION,
  applicationName: "크루허브",
  // 브라우저 파비콘 캐시에 예전 아이콘이 남지 않도록 버전 쿼리를 붙인다
  icons: {
    icon: [
      { url: "/crewhub-icon.svg?v=5", type: "image/svg+xml", sizes: "any" },
      { url: "/icon-192.png?v=5", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png?v=5", type: "image/png", sizes: "512x512" },
      { url: "/crewhub-logo.png?v=5", type: "image/png", sizes: "any" },
      { url: "/favicon.ico?v=4", sizes: "any" },
    ],
    shortcut: [{ url: "/favicon.ico?v=4", sizes: "any" }],
    apple: [{ url: "/apple-icon.png?v=5", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: "CrewHub",
    locale: "ko_KR",
    type: "website",
    images: [{ url: "/brand/crewhub-og.png", width: 1200, height: 630, alt: "CrewHub — 전국 러닝 크루가 모이는 크루허브" }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/brand/crewhub-og.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} ${notoSansKr.variable} h-full`}
    >
      <body className="flex min-h-full flex-col bg-[#f2f7ff] font-sans text-slate-900 antialiased">{children}</body>
    </html>
  );
}
