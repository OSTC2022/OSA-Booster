import type { Metadata } from "next";
import Link from "next/link";

import { CrewDirectory } from "@/components/crew-directory";
import { getSession } from "@/lib/auth";
import { getCrewDirectory } from "@/lib/crew-directory";
import { LOUNGE_CATEGORIES, isLoungeCategory, loungeBadgeClass, loungeCategoryMeta } from "@/lib/lounge";
import { getLoungePosts } from "@/lib/lounge-data";
import { formatKstShort } from "@/lib/room";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "크루허브 광장" };

export default async function LoungePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string; tab?: string }>;
}) {
  const sp = await searchParams;
  const tab: "crews" | "feed" = sp.tab === "feed" ? "feed" : "crews";
  const category = isLoungeCategory(sp.category) ? sp.category : null;
  const q = (sp.q ?? "").trim();
  const session = await getSession();
  const [directory, posts] = await Promise.all([
    tab === "crews" ? getCrewDirectory() : Promise.resolve(null),
    tab === "feed" ? getLoungePosts({ category, q }) : Promise.resolve([]),
  ]);
  const qs = q ? `q=${encodeURIComponent(q)}` : "";

  return (
    <div className="space-y-5">
      <section className="panel relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-ember-500/15 blur-3xl" />
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold">
              <span className="rounded-full bg-ember-500/15 px-2.5 py-1 text-ember-300">CREW LOUNGE</span>
            </div>
            <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              🏟️ 크루허브 광장
            </h1>
            <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-slate-300">
              지역별 인기 크루를 찾아보고, 크루 경계 없이 합동런·대회 정보·러닝팁을 나누는 곳입니다.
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
        <div className="relative mt-4 inline-flex w-full max-w-sm gap-1 rounded-2xl bg-black/30 p-1" role="tablist" aria-label="광장 메뉴">
          <Link
            href="/lounge?tab=crews"
            role="tab"
            aria-selected={tab === "crews"}
            className={`flex-1 rounded-xl px-4 py-2.5 text-center text-[13px] font-extrabold transition-colors ${
              tab === "crews" ? "bg-ember-500 text-night-950" : "text-slate-300 hover:bg-white/6"
            }`}
          >
            🏟️ 크루 탐색
          </Link>
          <Link
            href="/lounge?tab=feed"
            role="tab"
            aria-selected={tab === "feed"}
            className={`flex-1 rounded-xl px-4 py-2.5 text-center text-[13px] font-extrabold transition-colors ${
              tab === "feed" ? "bg-ember-500 text-night-950" : "text-slate-300 hover:bg-white/6"
            }`}
          >
            💬 소통 피드
          </Link>
        </div>
      </section>

      {tab === "crews" && directory ? (
        <CrewDirectory data={directory} />
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/lounge?tab=feed${qs ? `&${qs}` : ""}`}
                className={`rounded-xl border px-3.5 py-2 text-[12px] font-bold ${
                  !category
                    ? "border-ember-500/70 bg-ember-500/15 text-white"
                    : "border-white/10 bg-white/3 text-slate-300 hover:border-white/25"
                }`}
              >
                전체
              </Link>
              {LOUNGE_CATEGORIES.map((c) => (
                <Link
                  key={c.id}
                  href={`/lounge?tab=feed&category=${c.id}${q ? `&${qs}` : ""}`}
                  className={`rounded-xl border px-3.5 py-2 text-[12px] font-bold ${
                    category === c.id
                      ? "border-ember-500/70 bg-ember-500/15 text-white"
                      : "border-white/10 bg-white/3 text-slate-300 hover:border-white/25"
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
                className="field"
                placeholder="제목·내용·작성자·크루명으로 검색"
                aria-label="광장 검색"
              />
              <button type="submit" className="btn-ghost shrink-0">
                검색
              </button>
            </form>
          </section>

          <section className="space-y-2.5">
            {posts.length === 0 ? (
              <div className="panel p-10 text-center">
                <p className="text-[15px] font-bold text-white">
                  {q ? "검색 결과가 없습니다." : "아직 광장에 글이 없습니다."}
                </p>
                <p className="mt-1 text-[13px] text-slate-400">
                  첫 글을 남겨 다른 크루 러너들과 교류를 시작해 보세요.
                </p>
                {session && (
                  <Link href="/lounge/new" className="btn-primary mt-4">
                    ✏️ 첫 글 쓰기
                  </Link>
                )}
              </div>
            ) : (
              posts.map((post) => {
                const meta = loungeCategoryMeta(post.category);
                return (
                  <Link
                    key={post.id}
                    href={`/lounge/${post.id}`}
                    className="panel block p-4 transition-colors hover:border-white/20 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      {post.pinned && (
                        <span className="rounded-full bg-gold-400/15 px-2 py-0.5 text-gold-300">📌 고정</span>
                      )}
                      <span className={`rounded-full border px-2 py-0.5 ${loungeBadgeClass(post.category)}`}>
                        {meta.icon} {meta.label}
                      </span>
                    </div>
                    <h2 className="mt-2 text-[16px] font-extrabold text-white sm:text-[17px]">{post.title}</h2>
                    {post.content && (
                      <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-slate-400">{post.content}</p>
                    )}
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-200">{post.author.name}</span>
                      {post.author.crewName && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            background: `${post.author.crewColor ?? "#ff6a2a"}22`,
                            color: post.author.crewColor ?? "#ff6a2a",
                          }}
                        >
                          {post.author.crewName}
                        </span>
                      )}
                      <span>{formatKstShort(post.created_at)}</span>
                      <span>💬 {post.commentCount}</span>
                      <span>❤️ {post.likeCount}</span>
                    </div>
                  </Link>
                );
              })
            )}
          </section>
        </>
      )}
    </div>
  );
}
