import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Noto_Sans_KR } from "next/font/google";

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

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://osa-booster.vercel.app";
const SITE_TITLE = "크루허브 CrewHub — 전국 러닝 크루가 모이는 크루대항전·크루방";
const SITE_DESCRIPTION =
  "가민 자동 연동 크루대항전, 크루방 카페, 전체 광장, 크루 내부 팀전까지. 전국 러닝 크루가 모여 달리고 겨루는 크루허브(CrewHub).";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: "%s · 크루허브",
  },
  description: SITE_DESCRIPTION,
  applicationName: "크루허브",
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: "크루허브 CrewHub",
    locale: "ko_KR",
    type: "website",
    images: [{ url: "/brand/crewhub-og.png", width: 1200, height: 630, alt: "크루허브 CrewHub" }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/brand/crewhub-og.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#f2f7ff",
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
