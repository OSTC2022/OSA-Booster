import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getSession } from "@/lib/auth";
import { getCrewRoomPosts } from "@/lib/room-data";
import {
  ROOM_CATEGORIES,
  categoryBadgeClass,
  formatKstDateTime,
  formatKstShort,
  isRoomCategory,
  roomCategoryMeta,
} from "@/lib/room";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "크루방" };

export default async function CrewRoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ category?: string; q?: string; welcome?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const db = getDb();
  const { data: crewData } = await db.from("crews").select("*").eq("id", id).maybeSingle();
  if (!crewData) notFound();
  const crew = crewData as CrewRow;

  const category = isRoomCategory(sp.category) ? sp.category : null;
  const q = (sp.q ?? "").trim();
  const session = await getSession();
  const isMember = Boolean(session && session.member.crew_id === crew.id);

  if (!isMember) {
    return (
      <div className="panel mx-auto max-w-lg p-8 text-center">
        <h1 className="text-lg font-extrabold text-white">🔒 크루원 전용 공간입니다</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-400">
          <b className="text-slate-200">{crew.name}</b> 크루방은 이 크루의 크루원만 볼 수 있습니다.
          {session
            ? " 크루 코드로 이 크루에 합류하면 공지·정기런·훈련인증 글을 보고 참석할 수 있어요."
            : " 로그인 후 크루원만 이용할 수 있어요."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {session ? (
            <Link href={`/crews/${crew.id}`} className="btn-ghost">
              크루 페이지로
            </Link>
          ) : (
            <Link href={`/login?next=${encodeURIComponent(`/crews/${crew.id}/room`)}`} className="btn-primary">
              로그인 / 크루 합류
            </Link>
          )}
          <Link href="/lounge" className="btn-ghost">
            🏟️ 전체 광장 가기 →
          </Link>
        </div>
      </div>
    );
  }

  const posts = await getCrewRoomPosts({ crewId: crew.id, category, q });
  const base = `/crews/${crew.id}/room`;
  const qs = q ? `q=${encodeURIComponent(q)}` : "";

  return (
    <div className="space-y-5">
      {sp.welcome && (
        <section className="panel relative overflow-hidden border-emerald-400/35 p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-emerald-500/20 blur-3xl" />
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                입장 완료
              </div>
              <h2 className="mt-2 text-lg font-extrabold text-white sm:text-xl">
                🎉 {crew.name} 크루방에 오신 걸 환영합니다!
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-300">
                이제 공지·정기런·훈련인증 글을 보고 참석할 수 있어요. 궁금한 글을 눌러 보거나 첫 글을 남겨
                보세요.
              </p>
            </div>
            <Link href={`${base}/new`} className="btn-primary shrink-0">
              ✏️ 첫 글 남기기
            </Link>
          </div>
        </section>
      )}

      <section className="panel relative overflow-hidden p-5 sm:p-6">
        <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: crew.color }} />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <Link href={`/crews/${crew.id}`} className="text-slate-400 hover:text-white">
                ← {crew.name}
              </Link>
              <span className="rounded-full px-2.5 py-1" style={{ background: `${crew.color}22`, color: crew.color }}>
                CREW ROOM
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              🏠 {crew.name} 크루방
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-300">
              공지 · 정기런·번개 모임 참석 · 훈련인증 · 코스·대회 · 장비·질문까지 —
              카톡방에서 놓치기 쉬운 것을 이곳에 쌓아 둡니다.
            </p>
          </div>
          <div className="shrink-0">
            {isMember ? (
              <Link href={`${base}/new${category ? `?category=${category}` : ""}`} className="btn-primary">
                ✏️ 글쓰기
              </Link>
            ) : session ? (
              <span className="chip text-slate-300">이 크루의 크루원만 글을 쓸 수 있습니다</span>
            ) : (
              <Link href={`/login?next=${encodeURIComponent(`${base}/new`)}`} className="btn-primary">
                로그인하고 글쓰기
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* 카테고리 탭 + 검색 */}
      <section className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Link
            href={`${base}${qs ? `?${qs}` : ""}`}
            className={`rounded-xl border px-3.5 py-2 text-[12px] font-bold transition-colors ${
              !category
                ? "border-ember-500/70 bg-ember-500/15 text-white"
                : "border-white/10 bg-white/3 text-slate-300 hover:border-white/25"
            }`}
          >
            전체
          </Link>
          {ROOM_CATEGORIES.map((c) => (
            <Link
              key={c.id}
              href={`${base}?category=${c.id}${q ? `&${qs}` : ""}`}
              className={`rounded-xl border px-3.5 py-2 text-[12px] font-bold transition-colors ${
                category === c.id
                  ? "border-ember-500/70 bg-ember-500/15 text-white"
                  : "border-white/10 bg-white/3 text-slate-300 hover:border-white/25"
              }`}
            >
              {c.icon} {c.label}
            </Link>
          ))}
        </div>

        <form action={base} method="get" className="flex gap-2">
          {category && <input type="hidden" name="category" value={category} />}
          <input
            name="q"
            defaultValue={q}
            className="field"
            placeholder="제목·내용·작성자로 검색"
            aria-label="크루방 검색"
          />
          <button type="submit" className="btn-ghost shrink-0">
            검색
          </button>
        </form>
      </section>

      {/* 글 목록 */}
      <section className="space-y-2.5">
        {posts.length === 0 ? (
          <div className="panel p-10 text-center">
            <p className="text-[15px] font-bold text-white">
              {q ? "검색 결과가 없습니다." : "아직 이 게시판에 글이 없습니다."}
            </p>
            <p className="mt-1 text-[13px] text-slate-400">
              {isMember ? "첫 글을 남겨 크루방을 채워 보세요." : "크루원이 되면 글을 쓰고 참석할 수 있습니다."}
            </p>
            {isMember && (
              <Link href={`${base}/new${category ? `?category=${category}` : ""}`} className="btn-primary mt-4">
                ✏️ 첫 글 쓰기
              </Link>
            )}
          </div>
        ) : (
          posts.map((post) => {
            const meta = roomCategoryMeta(post.category);
            const isMeetup = post.category === "meetup";
            return (
              <Link
                key={post.id}
                href={`${base}/${post.id}`}
                className="panel block p-4 transition-colors hover:border-white/20 sm:p-5"
              >
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  {post.pinned && (
                    <span className="rounded-full bg-gold-400/15 px-2 py-0.5 text-gold-300">📌 고정</span>
                  )}
                  <span className={`rounded-full border px-2 py-0.5 ${categoryBadgeClass(post.category)}`}>
                    {meta.icon} {meta.label}
                  </span>
                  {post.category === "notice" && (
                    <span className="rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      필독
                    </span>
                  )}
                  {isMeetup && post.meetup_at && (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
                      📅 {formatKstDateTime(post.meetup_at)}
                    </span>
                  )}
                </div>
                <h2 className="mt-2 text-[16px] font-extrabold text-white sm:text-[17px]">{post.title}</h2>
                {post.content && (
                  <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-slate-400">{post.content}</p>
                )}
                {isMeetup && (
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-300">
                    {post.meetup_place && <span>📍 {post.meetup_place}</span>}
                    {post.meetup_pace && <span>⚡ {post.meetup_pace}</span>}
                    <span>
                      👥 참석 {post.rsvpCount}
                      {post.meetup_capacity ? `/${post.meetup_capacity}` : ""}명
                    </span>
                  </div>
                )}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-300">{post.authorName}</span>
                  <span>{formatKstShort(post.created_at)}</span>
                  <span>💬 {post.commentCount}</span>
                  <span>❤️ {post.likeCount}</span>
                </div>
              </Link>
            );
          })
        )}
      </section>
    </div>
  );
}
