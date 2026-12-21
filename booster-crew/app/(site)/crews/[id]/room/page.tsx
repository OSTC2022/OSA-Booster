import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { getSession, isApprovedMember, isCrewAdmin, isPendingCrewMember } from "@/lib/auth";
import { BoardViewSwitch } from "@/components/board-view-mode";
import { CrewMembersPanel, type RoomMemberItem } from "@/components/crew-members-panel";
import { CrewRoomTabs } from "@/components/crew-room-tabs";
import { RoomBoardList } from "@/components/room-board-list";
import { RoomUnifiedHeader } from "@/components/room-unified-header";
import { getCrewDirectory } from "@/lib/crew-directory";
import { getMembersByCrew } from "@/lib/data";
import { getPendingJoinRequestCount, getPendingJoinRequests } from "@/lib/join-requests";
import { todayKstDateKey } from "@/lib/kst";
import { getCrewRoomPosts } from "@/lib/room-data";
import { ROOM_CATEGORIES, isRoomCategory } from "@/lib/room";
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
  // 크루 정보와 로그인 세션을 병렬로 조회
  const [{ data: crewData }, session] = await Promise.all([
    db.from("crews").select("*").eq("id", id).maybeSingle(),
    getSession(),
  ]);
  if (!crewData) notFound();
  const crew = crewData as CrewRow;

  const category = isRoomCategory(sp.category) ? sp.category : null;
  const q = (sp.q ?? "").trim();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/crews/${crew.id}/room`)}`);
  if (isPendingCrewMember(session)) redirect("/home");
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

  const canManage =
    session?.member.crew_id === crew.id && isApprovedMember(session?.member) && isCrewAdmin(session?.member);
  const tab = sp.tab === "members" ? "members" : "board";

  if (tab === "members") {
    const [directory, pendingRequests, membersList, logsRes, connsRes] = await Promise.all([
      getCrewDirectory(),
      canManage ? getPendingJoinRequests(crew.id) : Promise.resolve([]),
      getMembersByCrew(crew.id),
      db.from("crew_mileage_logs").select("member_id, credited_km, activity_date").eq("crew_id", crew.id).eq("mileage_counted", true),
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
      avatarUrl: m.avatar_url ?? null,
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
        {crewEntry ? (
          <RoomUnifiedHeader
            entry={crewEntry}
            crew={{
              id: crew.id,
              name: crew.name,
              invite_code: crew.invite_code,
              approval_status: crew.approval_status,
            }}
            windowDays={directory.windowDays}
            canWrite={isMember}
            writeHref={`/crews/${crew.id}/room/new`}
            pending={(crew.approval_status ?? "approved") !== "approved"}
          />
        ) : null}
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
      {crewEntry ? (
        <RoomUnifiedHeader
          entry={crewEntry}
          crew={{
            id: crew.id,
            name: crew.name,
            invite_code: crew.invite_code,
            approval_status: crew.approval_status,
          }}
          windowDays={directory.windowDays}
          canWrite={isMember}
          writeHref={`${base}/new${category ? `?category=${category}` : ""}`}
          pending={(crew.approval_status ?? "approved") !== "approved"}
        />
      ) : null}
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

      {/* 카테고리 탭 + 검색 + 보기 방식 전환 */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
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
          <BoardViewSwitch testIdPrefix="room" />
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

      {/* 글 목록 (기본 목록형 · 개인별 카드형 전환) */}
      <RoomBoardList
        posts={posts}
        crewId={crew.id}
        base={base}
        canManage={canManage}
        isMember={isMember}
      />
    </div>
  );
}
