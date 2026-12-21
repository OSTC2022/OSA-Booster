import Link from "next/link";

import { CrewHubLogo } from "@/components/crewhub-logo";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-white/10 bg-night-950/60">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-7 text-[12px] text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <CrewHubLogo href="/board" tone="light" compact markClassName="h-8 w-8" className="shrink-0" />
          <span className="leading-relaxed">
            크루허브(CrewHub) — 전국 러닝 크루가 모이는 크루대항전·크루방 플랫폼
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link href="/board" className="hover:text-white">
            대항전 보드
          </Link>
          <Link href="/lounge" className="hover:text-white">
            크루 광장
          </Link>
          <Link href="/hall" className="hover:text-white">
            명예의 전당
          </Link>
          <Link href="/login" className="hover:text-white">
            크루 개설 / 코드 입장
          </Link>
          <span>© 2026 크루허브 CrewHub</span>
        </div>
      </div>
    </footer>
  );
}
