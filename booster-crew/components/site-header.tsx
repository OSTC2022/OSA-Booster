import Link from "next/link";

import { CrewHubLogo } from "@/components/crewhub-logo";
import { LogoutButton } from "@/components/logout-button";
import { getSession, isCrewAdmin, isPlatformAdmin } from "@/lib/auth";

export async function SiteHeader() {
  const session = await getSession();
  const member = session?.member ?? null;
  const crew = session?.crew ?? null;
  const navLink = "rounded-lg px-2.5 py-1.5 hover:bg-white/8 hover:text-white";

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-night-950/85 backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <CrewHubLogo href={member ? "/board" : "/"} tone="light" markClassName="h-8 w-8" />

        <nav className="ml-auto flex flex-wrap items-center justify-end gap-0.5 text-[12.5px] font-semibold text-slate-300 sm:gap-1.5 sm:text-[13px]">
          <Link href="/board" className={navLink}>
            대항전
          </Link>
          {member && crew && (
            <Link href={`/crews/${crew.id}/room`} className={navLink}>
              내 크루방
            </Link>
          )}
          <Link href="/lounge" className={navLink}>
            광장
          </Link>
          <Link href="/hall" className={`${navLink} hidden md:inline-block`}>
            명예의 전당
          </Link>
          {member ? (
            <>
              <Link href="/me" className={navLink}>
                내 기록
              </Link>
              {isCrewAdmin(member) && (
                <Link href="/crew" className={`${navLink} hidden sm:inline-block`}>
                  크루 관리
                </Link>
              )}
              {isPlatformAdmin(member) && (
                <Link href="/admin" className={`${navLink} hidden sm:inline-block`}>
                  플랫폼 관리
                </Link>
              )}
              <span className="mx-1 hidden h-5 w-px bg-white/15 sm:block" />
              <span className="max-w-[9rem] truncate rounded-full bg-ember-500/15 px-2.5 py-1 text-[12px] text-ember-300">
                {member.name}
                {crew ? ` · ${crew.name}` : ""}
              </span>
              <LogoutButton />
            </>
          ) : (
            <Link href="/login" className="btn-primary !px-3.5 !py-1.5 !text-[13px]">
              크루 코드 입장
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
