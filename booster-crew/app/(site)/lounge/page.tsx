import type { Metadata } from "next";
import Link from "next/link";

import { CrewDirectory } from "@/components/crew-directory";
import { LoungeBoard } from "@/components/lounge-board";
import { getSession, isPlatformAdmin } from "@/lib/auth";
import { getCrewDirectory } from "@/lib/crew-directory";
import { LOUNGE_CATEGORIES, isLoungeCategory } from "@/lib/lounge";
import { getLoungeBoardPosts } from "@/lib/lounge-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "크루허브 광장" };

export default async function LoungePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string; tab?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const tab: "crews" | "feed" = sp.tab === "feed" ? "feed" : "crews";
  const category = isLoungeCategory(sp.category) ? sp.category : null;
  const q = (sp.q ?? "").trim();
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const session = await getSession();
  const [directory, board] = await Promise.all([
    tab === "crews" ? getCrewDirectory() : Promise.resolve(null),
    tab === "feed" ? getLoungeBoardPosts({ category, q, page }) : Promise.resolve(null),
  ]);
  const qs = q ? `q=${encodeURIComponent(q)}` : "";

  return (
    <div className="space-y-5">
      <section className="panel relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-blue-50 blur-3xl" />
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              🏟️ 크루허브 광장
            </h1>
            <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-slate-500">
              지역별 인기 크루를 구경하고, 합동런·대회 정보·러닝팁·훈련 기록을 나누며 함께 동기부여 받는 러닝
              커뮤니티 광장입니다.
            </p>
          </div>
          <div className="shrink-0">
            {session ? (
              <Link href={`/lounge/new${category ? `?category=${category}` : ""}`} className="btn-primary">
                ✏️ 광장에 글쓰기
              </Link>
            ) : (
              <Link href={`/login?next=${encodeURIComponent("/lounge/new")}`} className="btn-primary">
                로그인하고 글쓰기
              </Link>
            )}
          </div>
        </div>

        {/* 서브 탭 — 크루 탐색 / 소통 피드 */}
        <div className="relative mt-4 inline-flex w-full max-w-sm gap-1 rounded-2xl bg-sky-100/70 p-1" role="tablist" aria-label="광장 메뉴">
          <Link
            href="/lounge?tab=crews"
            role="tab"
            aria-selected={tab === "crews"}
            className={`flex-1 rounded-xl px-4 py-2.5 text-center text-[13px] font-extrabold transition-colors ${
              tab === "crews" ? "bg-blue-600 text-white shadow-sm" : "text-slate-700 hover:bg-sky-50"
            }`}
          >
            🏟️ 크루 탐색
          </Link>
          <Link
            href="/lounge?tab=feed"
            role="tab"
            aria-selected={tab === "feed"}
            className={`flex-1 rounded-xl px-4 py-2.5 text-center text-[13px] font-extrabold transition-colors ${
              tab === "feed" ? "bg-blue-600 text-white shadow-sm" : "text-slate-700 hover:bg-sky-50"
            }`}
          >
            💬 소통 피드
          </Link>
        </div>
      </section>

      {tab === "crews" && directory ? (
        <CrewDirectory
          data={directory}
          viewer={{
            loggedIn: Boolean(session),
            myCrewId: session?.crew?.id ?? null,
            memberStatus: session?.member.join_status ?? "approved",
          }}
        />
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="게시판 카테고리">
              <Link
                href={`/lounge?tab=feed${qs ? `&${qs}` : ""}`}
                aria-current={!category ? "page" : undefined}
                data-testid="lounge-cat-all"
                className={`rounded-xl border px-3.5 py-2 text-[12px] font-bold ${
                  !category
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-sky-100 bg-sky-50 text-slate-700 hover:border-sky-300"
                }`}
              >
                전체
              </Link>
              {LOUNGE_CATEGORIES.map((c) => (
                <Link
                  key={c.id}
                  href={`/lounge?tab=feed&category=${c.id}${q ? `&${qs}` : ""}`}
                  aria-current={category === c.id ? "page" : undefined}
                  data-testid={`lounge-cat-${c.id}`}
                  className={`rounded-xl border px-3.5 py-2 text-[12px] font-bold ${
                    category === c.id
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-sky-100 bg-sky-50 text-slate-700 hover:border-sky-300"
                  }`}
                >
                  {c.icon} {c.label}
                </Link>
              ))}
            </div>

            <form action="/lounge" method="get" className="flex gap-2">
              <input type="hidden" name="tab" value="feed" />
              {category && <input type="hidden" name="category" value={category} />}
              <input
                name="q"
                defaultValue={q}
                data-testid="lounge-search-input"
                className="field"
                placeholder="제목·내용·작성자·크루명으로 검색"
                aria-label="광장 검색"
              />
              <button type="submit" data-testid="lounge-search-btn" className="btn-ghost shrink-0">
                검색
              </button>
            </form>
          </section>

          {board ? (
            <LoungeBoard
              key={`${category ?? "all"}-${q}-${board.page}`}
              initialData={board}
              category={category}
              q={q}
              viewer={{
                memberId: session?.member.id ?? null,
                isPlatformAdmin: Boolean(session && isPlatformAdmin(session.member)),
              }}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
