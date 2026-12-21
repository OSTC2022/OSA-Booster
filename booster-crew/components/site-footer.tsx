import Image from "next/image";
import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-night-950/60">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 text-[12px] text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5">
          <Image
            src="/brand/booster-logo.png"
            alt="BooSter Running Crew"
            width={86}
            height={40}
            className="h-8 w-auto opacity-90"
          />
          <span>크루허브(CrewHub) — 부스터 러닝크루가 운영하는 러닝 크루대항전 플랫폼</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link href="/" className="hover:text-white">
            대항전 보드
          </Link>
          <Link href="/login" className="hover:text-white">
            크루 개설 / 참여
          </Link>
          <span>가민 자동 인증 · 원스텝 트레이닝 센터</span>
        </div>
      </div>
    </footer>
  );
}
