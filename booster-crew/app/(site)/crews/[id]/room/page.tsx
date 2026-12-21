import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getSession, isApprovedMember, isCrewAdmin } from "@/lib/auth";
import { CopyButton } from "@/components/copy-button";
import { CrewMembersPanel, type RoomMemberItem } from "@/components/crew-members-panel";
import { CrewProfileHeader } from "@/components/crew-profile-header";
import { CrewRoomTabs } from "@/components/crew-room-tabs";
import { getCrewDirectory } from "@/lib/crew-directory";
import { getMembersByCrew } from "@/lib/data";
import { getPendingJoinRequestCount, getPendingJoinRequests } from "@/lib/join-requests";
import { todayKstDateKey } from "@/lib/kst";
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
  searchParams: Promise<{ category?: string; q?: string; welcome?: string; tab?: string }>;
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
  const isMember = Boolean(session && session.member.crew_id === crew.id && isApprovedMember(session.member));
  const isPendingApplicant = Boolean(session && session.member.crew_id === crew.id && !isApprovedMember(session.member));

  if (isPendingApplicant && session) {
    const pendingStatus = session.member.join_status === "rejected" ? "거절" : "승인 대기";
    return (
      <div className="panel mx-auto max-w-lg p-8 text-center" data-testid="crew-pending-notice">
        <h1 className="text-lg font-extrabold text-slate-900">⏳ {crew.name} 가입 {pendingStatus} 중입니다</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
          {pendingStatus === "승인 대기"
            ? "크루장 또는 운영진이 가입을 승인하면 크루방·주간 훈련표·대회 일정을 이용할 수 있어요. 승인되면 바로 들어올 수 있습니다."
            : "이번 크루 가입이 거절되었어요. 다른 크루 코드로 새로 가입 신청해 보세요."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/home" className="btn-primary">
            내 가입 신청 현황 보기
          </Link>
          <Link href="/lounge" className="btn-ghost">
            🏟️ 전체 광장 가기 →
          </Link>
        </div>
      </div>
    );
  }

  if (!isMember) {
    return (
      <div className="panel mx-auto max-w-lg p-8 text-center">
        <h1 className="text-lg font-extrabold text-slate-900">🔒 크루원 전용 공간입니다</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
          <b className="text-slate-800">{crew.name}</b> 크루방은 이 크루의 크루원만 볼 수 있습니다.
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

  const canManage = isCrewAdmin(session?.member);
  const tab = sp.tab === "members" ? "members" : "board";

  if (tab === "members") {
    const [directory, pendingRequests, membersList, logsRes, connsRes] = await Promise.all([
      getCrewDirectory(),
      canManage ? getPendingJoinRequests(crew.id) : Promise.resolve([]),
      getMembersByCrew(crew.id),
      db.from("crew_mileage_logs").select("member_id, credited_km, activity_date").eq("crew_id", crew.id),
      db.from("crew_garmin_connections").select("member_id").eq("crew_id", crew.id),
    ]);
    const crewEntry = directory.entries.find((e) => e.id === crew.id) ?? null;
    const monthKey = todayKstDateKey().slice(0, 7);
    const monthly = new Map<string, number>();
    const total = new Map<string, number>();
    for (const log of (logsRes.data as { member_id: string; credited_km: number | string; activity_date: string }[]) ?? []) {
      const km = Number(log.credited_km ?? 0);
      total.set(log.member_id, (total.get(log.member_id) ?? 0) + km);
      if ((log.activity_date ?? "").slice(0, 7) === monthKey) {
        monthly.set(log.member_id, (monthly.get(log.member_id) ?? 0) + km);
      }
    }
    const garminIds = new Set(((connsRes.data as { member_id: string }[]) ?? []).map((c) => c.member_id));
    const roomMembers: RoomMemberItem[] = membersList.map((m) => ({
      id: m.id,
      name: m.name,
      crewRole: m.crew_role,
      pb5k: m.pb_5k ?? null,
      pb10k: m.pb_10k ?? null,
      pbHalf: m.pb_half ?? null,
      pbFull: m.pb_full ?? null,
      monthlyKm: Math.round((monthly.get(m.id) ?? 0) * 10) / 10,
      totalKm: Math.round((total.get(m.id) ?? 0) * 10) / 10,
      garminConnected: garminIds.has(m.id),
      joinedAt: m.created_at,
    }));
    roomMembers.sort((a, b) => {
      const rank = (r: string) => (r === "owner" ? 0 : r === "manager" ? 1 : 2);
      return rank(a.crewRole) - rank(b.crewRole) || b.monthlyKm - a.monthlyKm || a.name.localeCompare(b.name);
    });
    return (
      <div className="space-y-5">
        <CrewRoomTabs crewId={crew.id} active="members" canManage={canManage} memberCount={crewEntry?.memberCount} />
        {crewEntry ? <CrewProfileHeader entry={crewEntry} windowDays={directory.windowDays} /> : null}
        <CrewMembersPanel
          members={roomMembers}
          pendingRequests={pendingRequests}
          viewerId={session?.member.id ?? ""}
          viewerRole={session?.member.crew_role ?? "member"}
          canManage={canManage}
        />
      </div>
    );
  }

  const [posts, directory, pendingJoinCount] = await Promise.all([
    getCrewRoomPosts({ crewId: crew.id, category, q }),
    getCrewDirectory(),
    canManage ? getPendingJoinRequestCount(crew.id) : Promise.resolve(0),
  ]);
  const crewEntry = directory.entries.find((e) => e.id === crew.id) ?? null;
  const base = `/crews/${crew.id}/room`;
  const qs = q ? `q=${encodeURIComponent(q)}` : "";

  return (
    <div className="space-y-5">
      <CrewRoomTabs crewId={crew.id} active="board" canManage={canManage} memberCount={crewEntry?.memberCount} />
      {crewEntry ? <CrewProfileHeader entry={crewEntry} windowDays={directory.windowDays} /> : null}
      {canManage && pendingJoinCount > 0 ? (
        <Link
          href="/crew#join-requests"
          data-testid="room-pending-join-banner"
          className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12.5px] font-bold text-amber-800 transition hover:bg-amber-100"
        >
          <span>⏳ 가입 신청 {pendingJoinCount}명이 승인을 기다리고 있어요.</span>
          <span className="shrink-0 text-blue-700">가입 신청 관리 →</span>
        </Link>
      ) : null}
      {sp.welcome && (
        <section className="panel relative overflow-hidden border-emerald-200 p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-emerald-100 blur-3xl" />
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                입장 완료
              </div>
              <h2 className="mt-2 text-lg font-extrabold text-slate-900 sm:text-xl">
                🎉 {crew.name} 크루방에 오신 걸 환영합니다!
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-700">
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
              <Link href={`/crews/${crew.id}`} className="text-slate-500 hover:text-blue-700">
                ← {crew.name}
              </Link>
              <span className="rounded-full px-2.5 py-1" style={{ background: `${crew.color}22`, color: crew.color }}>
                CREW ROOM
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              🏠 {crew.name} 크루방
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-700">
              공지 · 정기런·번개 모임 참석 · 훈련인증 · 코스·대회 · 장비·질문까지 —
              카톡방에서 놓치기 쉬운 것을 이곳에 쌓아 둡니다.
            </p>
            {/* 크루 코드 — 크루원 전용 공간(크루방)에서만 표시·복사 가능 */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-slate-600">
              <span className="text-slate-500">우리 크루 코드</span>
              <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-[13.5px] font-extrabold tracking-[0.16em] text-slate-900">
                {crew.invite_code}
              </span>
              <CopyButton value={crew.invite_code} label="코드 복사" className="btn-ghost !px-2.5 !py-1 !text-[11.5px]" />
              {crew.approval_status === "pending" && (
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                  ⏳ 개설 승인 대기 중
                </span>
              )}
              <span className="text-[11px] font-normal text-slate-400">이 화면은 크루원만 볼 수 있어요</span>
            </div>
          </div>
          <div className="shrink-0">
            {isMember ? (
              <Link href={`${base}/new${category ? `?category=${category}` : ""}`} className="btn-primary">
                ✏️ 글쓰기
              </Link>
            ) : session ? (
              <span className="chip text-slate-700">이 크루의 크루원만 글을 쓸 수 있습니다</span>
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
                ? "border-blue-500 bg-blue-50 text-blue-700"
                : "border-sky-100 bg-sky-50 text-slate-700 hover:border-sky-300"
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
                  ? "border-blue-500 bg-blue-50 text-blue-700"
                  : "border-sky-100 bg-sky-50 text-slate-700 hover:border-sky-300"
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
            <p className="text-[15px] font-bold text-slate-900">
              {q ? "검색 결과가 없습니다." : "아직 이 게시판에 글이 없습니다."}
            </p>
            <p className="mt-1 text-[13px] text-slate-500">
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
                className="panel block p-4 transition-colors hover:border-sky-200 sm:p-5"
              >
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  {post.pinned && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">📌 고정</span>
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
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                      📅 {formatKstDateTime(post.meetup_at)}
                    </span>
                  )}
                </div>
                <h2 className="mt-2 text-[16px] font-extrabold text-slate-900 sm:text-[17px]">{post.title}</h2>
                {post.content && (
                  <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-slate-500">{post.content}</p>
                )}
                {isMeetup && (
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-700">
                    {post.meetup_place && <span>📍 {post.meetup_place}</span>}
                    {post.meetup_pace && <span>⚡ {post.meetup_pace}</span>}
                    <span>
                      👥 참석 {post.rsvpCount}
                      {post.meetup_capacity ? `/${post.meetup_capacity}` : ""}명
                    </span>
                  </div>
                )}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                  <span className="font-semibold text-slate-700">{post.authorName}</span>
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
