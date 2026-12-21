import Image from "next/image";
import Link from "next/link";

import { getSession, isCrewAdmin, isPlatformAdmin } from "@/lib/auth";

export async function SiteHeader() {
  const session = await getSession();
  const member = session?.member ?? null;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-night-950/85 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <Image
            src="/brand/booster-mascot-icon.svg"
            alt="크루허브"
            width={34}
            height={34}
            className="h-8 w-8 rounded-full ring-1 ring-white/20"
            priority
          />
          <span className="leading-tight">
            <span className="block text-[15px] font-extrabold tracking-tight text-white">
              크루허브
            </span>
            <span className="block text-[10px] font-semibold tracking-[0.18em] text-ember-400">
              CREWHUB
            </span>
          </span>
        </Link>

        <nav className="ml-auto flex flex-wrap items-center justify-end gap-1 text-[13px] font-semibold text-slate-300 sm:gap-1.5">
          <Link href="/" className="rounded-lg px-2.5 py-1.5 hover:bg-white/8 hover:text-white">
            대항전
          </Link>
          <Link href="/lounge" className="rounded-lg px-2.5 py-1.5 hover:bg-white/8 hover:text-white">
            광장
          </Link>
          {member ? (
            <>
              <Link href="/me" className="rounded-lg px-2.5 py-1.5 hover:bg-white/8 hover:text-white">
                내 기록
              </Link>
              {isCrewAdmin(member) && (
                <Link
                  href="/crew"
                  className="rounded-lg px-2.5 py-1.5 hover:bg-white/8 hover:text-white"
                >
                  크루 관리
                </Link>
              )}
              {isPlatformAdmin(member) && (
                <Link
                  href="/admin"
                  className="rounded-lg px-2.5 py-1.5 hover:bg-white/8 hover:text-white"
                >
                  플랫폼 관리
                </Link>
              )}
              <span className="mx-1 hidden h-5 w-px bg-white/15 sm:block" />
              <span className="max-w-[9rem] truncate rounded-full bg-ember-500/15 px-2.5 py-1 text-[12px] text-ember-300">
                {member.name}
                {session?.crew ? ` · ${session.crew.name}` : ""}
              </span>
            </>
          ) : (
            <Link href="/login" className="btn-primary !px-3.5 !py-1.5 !text-[13px]">
              참여 / 로그인
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
