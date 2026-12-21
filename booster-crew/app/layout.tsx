import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Noto_Sans_KR } from "next/font/google";

import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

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

export const metadata: Metadata = {
  title: {
    default: "크루허브 CrewHub — 러닝 크루대항전",
    template: "%s · 크루허브",
  },
  description:
    "러닝 크루들이 모여 겨루는 크루허브(CrewHub) — 크루대항전 랭킹, 크루 내부 팀전, 크루 월 구독, 가민 자동 인증까지.",
  applicationName: "크루허브",
  icons: {
    icon: [{ url: "/brand/booster-mascot-icon.svg", type: "image/svg+xml" }],
  },
  openGraph: {
    title: "크루허브 CrewHub — 러닝 크루대항전",
    description: "러닝 크루들이 모여 겨루는 크루허브 — 크루대항전·크루 내부 팀전·가민 자동 인증",
    locale: "ko_KR",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#090b12",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} ${notoSansKr.variable} h-full`}
    >
      <body className="flex min-h-full flex-col bg-night-950 font-sans antialiased">
        <div className="ember-glow min-h-full">
          <SiteHeader />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-5 sm:px-6 lg:px-8">
            {children}
          </main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
