import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  getSession,
  isCrewAdmin,
  isPendingCrewMember,
  sessionMemberForCrew,
} from "@/lib/auth";
import { attendanceDateLabel, isDateKeyInRange, resolveAttendancePeriod } from "@/lib/attendance";
import { CrewAttendancePanel, type AttendanceMemberItem, type AttendanceRunItem } from "@/components/crew-attendance-panel";
import { CrewAttendanceStats, type AttendanceStatsRow } from "@/components/crew-attendance-stats";
import { CrewMileagePanel, type CrewMileageMemberItem } from "@/components/crew-mileage-panel";
import { ShoeCloset } from "@/components/shoe-closet";
import { loadShoeBoard } from "@/lib/member-shoes-server";
import { BoardViewSwitch } from "@/components/board-view-mode";
import { CrewMembersPanel, type RoomMemberItem } from "@/components/crew-members-panel";
import { HChipStrip } from "@/components/h-scroll-chips";
import { MemberAvatar } from "@/components/member-avatar";
import { MemberNameButton } from "@/components/member-profile-modal";
import { RoomBoardList } from "@/components/room-board-list";
import { RoomUnifiedHeader } from "@/components/room-unified-header";
import { loadCrewBadges } from "@/lib/crew-badges-server";
import { getCrewDirectory, type CrewDirectoryEntry } from "@/lib/crew-directory";
import { parseCrewCardCustomization } from "@/lib/crew-card-custom";
import { parseStoredMonthlyTargetKm, resolveCrewMonthlyTargetKm } from "@/lib/crew-monthly-target";
import { parseCardCustomization } from "@/lib/card-custom";
import { getMembersByCrew } from "@/lib/data";
import { getPendingJoinRequestCount, getPendingJoinRequests } from "@/lib/join-requests";
import { diffDateKeys, todayKstDateKey } from "@/lib/kst";
import { getCrewRoomPosts } from "@/lib/room-data";
import { loadRoomHeroExtras } from "@/lib/room-hero";
import { ROOM_CATEGORIES, isRoomCategory } from "@/lib/room";
import { isRoomTabKey, normalizeRoomTabOrder, type RoomTabKey } from "@/lib/room-tabs";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "크루방" };

function isMonthKey(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value));
}

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthRange(monthKey: string): { start: string; end: string } {
  const [y, m] = monthKey.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${monthKey}-01`, end: `${monthKey}-${String(lastDay).padStart(2, "0")}` };
}

function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  return `${y}년 ${m}월`;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * TTL 디렉터리 캐시 대신 이 요청의 최신 crews 행으로 카드 꾸미기·월간 목표를 덮어쓴다.
 *  · 목표 저장 직후 다른 함수 인스턴스가 10초 캐시를 들고 있어도 카드 게이지·목표가 바로 최신으로 보인다.
 */
function withFreshCrewOverrides(
  entry: CrewDirectoryEntry | null,
  crew: CrewRow,
  monthlyKmOverride?: number,
): CrewDirectoryEntry | null {
  if (!entry) return null;
  const monthlyKm = monthlyKmOverride ?? entry.monthlyKm;
  return {
    ...entry,
    cardCustomization: parseCrewCardCustomization(crew.card_customization),
    monthlyKm,
    monthlyTargetKm: resolveCrewMonthlyTargetKm(monthlyKm, crew.monthly_target_km),
    monthlyTargetIsCustom: parseStoredMonthlyTargetKm(crew.monthly_target_km) !== null,
  };
}

export default async function CrewRoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ category?: string; q?: string; welcome?: string; tab?: string; month?: string; mode?: string; att?: string }>;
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
  if (isPendingCrewMember(session) && session.crew?.id === crew.id) redirect("/home");
  // 다중 크루 — 이 크루에서의 소속(crew_memberships) 기준으로 판정·역할을 적용한다
  const viewerScoped = sessionMemberForCrew(session, crew.id);
  const crewMembership = viewerScoped?.membership ?? null;
  const viewerMember = viewerScoped?.member ?? session.member;
  const isMember = Boolean(crewMembership && (crewMembership.joinStatus ?? "approved") === "approved");
  const isPendingApplicant = Boolean(crewMembership && (crewMembership.joinStatus ?? "approved") !== "approved");

  if (isPendingApplicant && session) {
    const pendingStatus = crewMembership?.joinStatus === "rejected" ? "거절" : "승인 대기";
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

  const canManage = isMember && isCrewAdmin(viewerMember);
  const tabOrder = normalizeRoomTabOrder(crew.room_tab_order);
  // 쿼리스트링 tab 이 없으면 운영진이 저장한 순서의 맨 앞 탭이 기본 진입 화면
  const activeTab: RoomTabKey = isRoomTabKey(sp.tab) ? sp.tab : tabOrder[0];
  if (activeTab === "training") redirect(`/crews/${crew.id}/training`);
  if (activeTab === "marathon") redirect(`/crews/${crew.id}/marathon`);
  if (activeTab === "calendar") redirect(`/crews/${crew.id}/calendar`);
  if (activeTab === "votes") redirect(`/crews/${crew.id}/votes`);
  if (activeTab === "challenge") redirect(`/crews/${crew.id}/challenge`);

  const base = `/crews/${crew.id}/room`;
  const viewerId = viewerMember.id;
  const currentMonthKey = todayKstDateKey().slice(0, 7);
  const viewerRole = viewerMember.crew_role ?? "member";
  const canAssignRoles = viewerRole === "owner" || viewerMember.platform_role === "admin";

  /* ─────────────────────────── 월간 마일리지 랭킹 탭 ─────────────────────────── */
  if (activeTab === "ranking") {
    const monthKey = isMonthKey(sp.month) ? sp.month : currentMonthKey;
    const { start: monthStart, end: monthEnd } = monthRange(monthKey);
    const prevMonth = shiftMonth(monthKey, -1);
    const nextMonth = shiftMonth(monthKey, 1);
    // 단순 크루 마일리지 — 기록의 member_id 가 이 크루 승인 크루원이면 반영(2개 크루 가입 시 양쪽 크루방 모두에 반영).
    //  · crew_mileage_logs 는 대항전 메인 크루 1곳에만 저장되지만, 단순 랭킹은 크루원 기준으로 집계한다.
    const membersList = await getMembersByCrew(crew.id);
    const memberIds = membersList.map((m) => m.id);
    const [directory, logsRes, attendanceRes, connsRes, hero, crewBadgeTask] = await Promise.all([
      getCrewDirectory(),
      memberIds.length > 0
        ? db
            .from("crew_mileage_logs")
            .select("member_id, distance_km, activity_date")
            .in("member_id", memberIds)
            .gte("activity_date", monthStart)
            .lte("activity_date", monthEnd)
        : Promise.resolve({ data: [] as { member_id: string; distance_km: number | string; activity_date: string }[], error: null }),
      db
        .from("crew_attendance_records")
        .select("member_id")
        .eq("crew_id", crew.id)
        .eq("status", "attended")
        .gte("attended_date", monthStart)
        .lte("attended_date", monthEnd),
      // 가민 연동 표시는 대표 크루(crew_id)가 아니라 이 크루 소속 크루원(member_id) 기준 — 2개 크루 소속 회원도 정상 표시
      memberIds.length > 0
        ? db.from("crew_garmin_connections").select("member_id").in("member_id", memberIds)
        : Promise.resolve({ data: [] as { member_id: string }[], error: null }),
      loadRoomHeroExtras(crew),
      loadCrewBadges(db, crew),
    ]);
    if (logsRes.error) console.error("[room-ranking] logs", logsRes.error.message);
    if (attendanceRes.error) console.error("[room-ranking] attendance", attendanceRes.error.message);

    const kmByMember = new Map<string, number>();
    const runsByMember = new Map<string, number>();
    for (const log of (logsRes.data as { member_id: string; distance_km: number | string }[] | null) ?? []) {
      const km = Number(log.distance_km ?? 0);
      kmByMember.set(log.member_id, (kmByMember.get(log.member_id) ?? 0) + km);
      runsByMember.set(log.member_id, (runsByMember.get(log.member_id) ?? 0) + 1);
    }
    const attendanceByMember = new Map<string, number>();
    for (const row of (attendanceRes.data as { member_id: string }[] | null) ?? []) {
      attendanceByMember.set(row.member_id, (attendanceByMember.get(row.member_id) ?? 0) + 1);
    }
    const garminIds = new Set(((connsRes.data as { member_id: string }[] | null) ?? []).map((c) => c.member_id));
    const crewEntryRaw = directory.entries.find((e) => e.id === crew.id) ?? null;
    // ⚙ 카드 꾸미기·크루원 공개 범위·월간 목표는 TTL 디렉터리 캐시 대신 이 요청의 최신 crews 행 값으로 덮어써 저장 직후 즉시 반영
    const crewEntry = withFreshCrewOverrides(crewEntryRaw, crew);

    const ranked = membersList
      .map((m) => ({
        id: m.id,
        name: m.name,
        avatarUrl: m.avatar_url ?? null,
        avatarFrame: parseCardCustomization(m.card_customization).avatarFrame,
        crewRole: m.crew_role,
        monthlyKm: round1(kmByMember.get(m.id) ?? 0),
        runCount: runsByMember.get(m.id) ?? 0,
        attendanceCount: attendanceByMember.get(m.id) ?? 0,
        garminConnected: garminIds.has(m.id),
      }))
      .sort(
        (a, b) =>
          b.monthlyKm - a.monthlyKm ||
          b.runCount - a.runCount ||
          b.attendanceCount - a.attendanceCount ||
          a.name.localeCompare(b.name, "ko"),
      );
    const maxKm = Math.max(ranked[0]?.monthlyKm ?? 0, 0.01);
    // 매월 자동 마일리지 챌린지 — KST 이번 달이면 진행 중(D-N), 지난 달이면 종료 + 최종 1위
    const todayKey = todayKstDateKey();
    const monthState: "active" | "ended" | "upcoming" =
      monthKey === currentMonthKey ? "active" : monthKey < currentMonthKey ? "ended" : "upcoming";
    const daysToMonthEnd = diffDateKeys(todayKey, monthEnd);
    const monthDday = daysToMonthEnd <= 0 ? "D-DAY" : `D-${daysToMonthEnd}`;
    const topMember = ranked[0] ?? null;
    const top3 = ranked.slice(0, 3);
    const rest = ranked.slice(3);
    const medal = ["🥇", "🥈", "🥉"];
    const roleTag = (role: string) => (role === "owner" ? "크루장" : role === "manager" ? "운영진" : null);

    return (
      <div className="space-y-5">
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
            pending={(crew.approval_status ?? "approved") !== "approved"}
            hero={hero}
            crewBadges={crewBadgeTask.badges}
            crewBadgeStats={crewBadgeTask.stats}
            canManage={canManage}
            isCompetitionCrew={crewMembership?.isCompetitionCrew ?? false}
          />
        ) : null}

        <section className="panel relative overflow-hidden p-4 sm:p-5" data-testid="crew-monthly-ranking">
          <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-blue-100/70 blur-3xl" />
          <div className="relative flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[17px] font-extrabold tracking-tight text-slate-900 sm:text-[19px]">
                🏅 크루방 · 월간 마일리지 랭킹
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-testid="ranking-month-status">
                {monthState === "active" ? (
                  <span
                    data-testid="ranking-status-active"
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700 ring-1 ring-emerald-200"
                  >
                    <span className="h-1.5 w-1.5 animate-live-pulse rounded-full bg-emerald-500" aria-hidden="true" />
                    진행 중 · {monthDday} (이번 달 자동 집계)
                  </span>
                ) : monthState === "ended" ? (
                  <>
                    <span
                      data-testid="ranking-status-ended"
                      className="inline-flex items-center gap-1 rounded-full bg-slate-700 px-2.5 py-1 text-[11px] font-extrabold text-white"
                    >
                      종료
                    </span>
                    {topMember ? (
                      <span
                        data-testid="ranking-status-champion"
                        className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-100 to-yellow-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-800 ring-1 ring-amber-300"
                      >
                        🏆 최종 1위 {topMember.name}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span
                    data-testid="ranking-status-upcoming"
                    className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-700 ring-1 ring-amber-200"
                  >
                    시작 전 · 매월 1일 자동 오픈
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[11.5px] text-slate-500">
                인정 마일리지 기준 · 출석은 정기런 출석 인정 횟수 · 매월 1일 자동 시작 · 말일 자동 마감
              </p>
            </div>
            <div className="flex items-center gap-1" data-testid="ranking-month-picker">
              <Link
                href={`${base}?tab=ranking&month=${prevMonth}`}
                data-testid="ranking-month-prev"
                aria-label="이전 달"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 bg-white text-[12px] font-extrabold text-slate-600 hover:border-sky-300 hover:text-blue-700"
              >
                ◀
              </Link>
              <span
                data-testid="ranking-month-label"
                className="inline-flex h-8 min-w-[102px] items-center justify-center rounded-lg border border-sky-100 bg-sky-50 px-3 text-[12px] font-extrabold tabular-nums text-slate-800"
              >
                {monthLabel(monthKey)}
              </span>
              {nextMonth <= currentMonthKey ? (
                <Link
                  href={`${base}?tab=ranking&month=${nextMonth}`}
                  data-testid="ranking-month-next"
                  aria-label="다음 달"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 bg-white text-[12px] font-extrabold text-slate-600 hover:border-sky-300 hover:text-blue-700"
                >
                  ▶
                </Link>
              ) : (
                <span
                  aria-hidden="true"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-50 bg-slate-50 text-[12px] font-extrabold text-slate-300"
                >
                  ▶
                </span>
              )}
            </div>
          </div>

          {ranked.length === 0 ? (
            <p className="mt-6 rounded-xl border border-dashed border-sky-200 bg-sky-50/40 px-3 py-8 text-center text-[12.5px] text-slate-500">
              아직 크루원이 없습니다.
            </p>
          ) : (
            <>
              {/* 포디움 1~3위 — 2위 좌 · 1위 중앙 강조 · 3위 우
                  카드 높이는 배지(나·운영진·크루장) 유무와 무관하게 1위 > 2위 > 3위 고정 계단
                  (1위 256 · 2위 214 · 3위 178px — 1위 대비 2위 -42px, 3위 -78px).
                  배지는 1줄 고정 슬롯에 넣고 km·횟수 블록은 mt-auto로 하단 정렬한다.
                  3위(178px)는 px-2 py-2.5·gap-0.5·슬림 배지 슬롯으로 내용이 절대 잘리지 않게 한다. */}
              <div className="relative mt-5 grid grid-cols-3 items-end gap-2 sm:gap-3" data-testid="ranking-podium">
                {[top3[1], top3[0], top3[2]].map((m, slot) => {
                  if (!m) return <div key={`empty-${slot}`} aria-hidden="true" />;
                  const rank = m.id === top3[0]?.id ? 1 : m.id === top3[1]?.id ? 2 : 3;
                  const isSelf = m.id === viewerId;
                  const role = roleTag(m.crewRole);
                  const first = rank === 1;
                  const podiumHeight = first ? "h-[256px]" : rank === 2 ? "h-[214px]" : "h-[178px]";
                  const podiumAvatar = first ? 66 : rank === 2 ? 50 : 42;
                  return (
                    <MemberNameButton
                      key={m.id}
                      memberId={m.id}
                      name={m.name}
                      avatarUrl={m.avatarUrl}
                      className={`flex w-full flex-col overflow-hidden rounded-2xl px-2 py-2.5 text-center transition-transform active:scale-[0.98] sm:px-2.5 ${podiumHeight} ${
                        first
                          ? "border-2 border-amber-400 bg-gradient-to-b from-amber-50 via-white to-blue-50 shadow-[0_18px_36px_-16px_rgba(245,158,11,0.7),0_4px_12px_-6px_rgba(245,158,11,0.35)]"
                          : rank === 2
                            ? "border border-slate-200 bg-gradient-to-b from-slate-50 to-white shadow-[0_10px_22px_-16px_rgba(100,116,139,0.55)]"
                            : "border border-orange-200 bg-gradient-to-b from-orange-50/70 to-white"
                      } ${isSelf ? "ring-2 ring-blue-300" : ""}`}
                    >
                      <span
                        className={`flex min-h-0 w-full flex-1 flex-col items-center ${first ? "gap-1" : "gap-0.5"}`}
                        data-testid={`ranking-podium-${rank}`}
                        data-member-id={m.id}
                      >
                        <span className="flex w-full shrink-0 flex-col items-center gap-0.5">
                          <span className={`leading-none ${first ? "text-[18px]" : "text-[16px]"}`} aria-hidden="true">
                            {medal[rank - 1]}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full px-1.5 py-0.5 leading-none font-extrabold ${
                              first ? "bg-amber-200/80 text-[10px] text-amber-900" : "bg-slate-100 text-[9.5px] text-slate-600"
                            }`}
                          >
                            {rank}위
                          </span>
                        </span>
                        <span className={`relative inline-flex shrink-0 ${first ? "mt-1 ring-2 ring-amber-300 ring-offset-2 ring-offset-white" : "mt-0.5"} rounded-full`}>
                          <MemberAvatar
                            name={m.name}
                            avatarUrl={m.avatarUrl}
                            size={podiumAvatar}
                            ring={false}
                            frame={m.avatarFrame ?? null}
                            testId={`ranking-podium-avatar-${rank}`}
                          />
                        </span>
                        {/* 이름 + `나` 배지 — 1줄 고정 슬롯(넘치면 말줄임) */}
                        <span className={`flex w-full shrink-0 items-center justify-center gap-1 overflow-hidden px-0.5 ${first ? "h-[20px]" : "h-[18px]"}`}>
                          <span className={`min-w-0 truncate leading-none font-extrabold text-slate-900 ${first ? "text-[13.5px]" : "text-[12.5px]"}`}>
                            {m.name}
                          </span>
                          {isSelf ? (
                            <span className="shrink-0 rounded-full bg-blue-600 px-1.5 py-0.5 text-[9px] leading-none font-extrabold text-white">
                              나
                            </span>
                          ) : null}
                        </span>
                        {/* 운영진·크루장 배지 — 역할이 없어도 같은 높이의 슬림 슬롯 유지 */}
                        <span className={`flex w-full shrink-0 items-center justify-center overflow-hidden ${first ? "h-[16px]" : "h-[15px]"}`}>
                          {role ? (
                            <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[9.5px] leading-none font-bold text-slate-700">
                              {role}
                            </span>
                          ) : null}
                        </span>
                        {/* km·횟수·출석 — 카드 하단 고정 정렬 */}
                        <span className="mt-auto flex w-full shrink-0 flex-col items-center">
                          <span className={`font-mono leading-none font-extrabold text-blue-600 ${first ? "text-[18px]" : "text-[14px]"}`}>
                            {m.monthlyKm.toFixed(1)}
                            <span className="ml-0.5 text-[10px] font-bold text-slate-500">km</span>
                          </span>
                          <span className={`text-[10px] leading-none font-semibold whitespace-nowrap text-slate-500 ${first ? "mt-1" : "mt-0.5"}`}>
                            🏃 {m.runCount}회 · ✅ 출석 {m.attendanceCount}회
                          </span>
                        </span>
                      </span>
                    </MemberNameButton>
                  );
                })}
              </div>

              {/* 4위 ~ 전체 순위 리스트 */}
              {rest.length > 0 ? (
                <ol className="mt-5 space-y-2" data-testid="ranking-list">
                  {rest.map((m, idx) => {
                    const rank = idx + 4;
                    const isSelf = m.id === viewerId;
                    const role = roleTag(m.crewRole);
                    const pct = Math.min(100, Math.max(0, (m.monthlyKm / maxKm) * 100));
                    return (
                      <li
                        key={m.id}
                        data-testid={`ranking-row-${m.id}`}
                        data-rank={rank}
                        data-self={isSelf ? "true" : "false"}
                        className={`rounded-2xl border px-2.5 py-2 transition-colors ${
                          isSelf
                            ? "border-blue-300 bg-blue-50/70"
                            : "border-sky-100 bg-white hover:border-sky-200"
                        }`}
                      >
                        <MemberNameButton
                          memberId={m.id}
                          name={m.name}
                          avatarUrl={m.avatarUrl}
                          className="w-full"
                        >
                          <span className="flex w-full items-center gap-2.5">
                            <span className="w-5 shrink-0 text-center text-[13px] font-extrabold tabular-nums text-slate-500">
                              {rank}
                            </span>
                            <MemberAvatar
                              name={m.name}
                              avatarUrl={m.avatarUrl}
                              size={34}
                              ring={false}
                              frame={m.avatarFrame ?? null}
                              testId={`ranking-row-avatar-${m.id}`}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-1">
                                <span className="truncate text-[13px] font-extrabold text-slate-900">
                                  {m.name}
                                </span>
                                {isSelf ? (
                                  <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[9.5px] font-extrabold text-white">
                                    나
                                  </span>
                                ) : null}
                                {role ? (
                                  <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-700">
                                    {role}
                                  </span>
                                ) : null}
                                {m.garminConnected ? (
                                  <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-700">
                                    ⌚
                                  </span>
                                ) : null}
                              </span>
                              <span className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-sky-50">
                                <span
                                  className="block h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400"
                                  style={{ width: `${pct}%` }}
                                />
                              </span>
                            </span>
                            <span className="shrink-0 text-right whitespace-nowrap">
                              <span className="block font-mono text-[13.5px] font-extrabold text-blue-600">
                                {m.monthlyKm.toFixed(1)}
                                <span className="ml-0.5 text-[10px] font-bold text-slate-500">km</span>
                              </span>
                              <span className="mt-0.5 block text-[10px] font-semibold text-slate-500">
                                🏃 {m.runCount}회 · ✅ 출석 {m.attendanceCount}회
                              </span>
                            </span>
                          </span>
                        </MemberNameButton>
                      </li>
                    );
                  })}
                </ol>
              ) : rest.length === 0 && ranked.length <= 3 ? (
                <p className="mt-4 text-center text-[11.5px] text-slate-400">
                  크루원이 3명 이하라 포디움에 모두 표시됐어요.
                </p>
              ) : null}

              <p className="mt-4 text-center text-[10.5px] text-slate-400">
                이름을 누르면 멤버 프로필 카드가 열립니다 · 이번 달 인정 기록 {ranked.reduce((s, m) => s + m.runCount, 0)}회
              </p>
            </>
          )}
        </section>
      </div>
    );
  }

  /* ─────────────────────────────── 마일리지 탭 ─────────────────────────────── */
  if (activeTab === "mileage") {
    const monthKey = isMonthKey(sp.month) ? sp.month : currentMonthKey;
    const { start: monthStart, end: monthEnd } = monthRange(monthKey);
    const prevMonth = shiftMonth(monthKey, -1);
    const nextMonth = shiftMonth(monthKey, 1);
    // 실제 개인 마일리지(crew_mileage_logs.distance_km 100%) — 이 크루 승인 크루원 기록을 크루원 기준으로 합산
    const membersList = await getMembersByCrew(crew.id);
    const memberIds = membersList.map((m) => m.id);
    const [directory, logsRes, hero, crewBadgeTask, viewerShoeBoard] = await Promise.all([
      getCrewDirectory(),
      memberIds.length > 0
        ? db
            .from("crew_mileage_logs")
            .select("member_id, distance_km, activity_date")
            .in("member_id", memberIds)
            .gte("activity_date", monthStart)
            .lte("activity_date", monthEnd)
        : Promise.resolve({ data: [] as { member_id: string; distance_km: number | string; activity_date: string }[], error: null }),
      loadRoomHeroExtras(crew),
      loadCrewBadges(db, crew),
      // 👟 내 신발장 (보는 사람 본인) — 마일리지 탭 상단
      loadShoeBoard(db, viewerId),
    ]);
    if (logsRes.error) console.error("[room-mileage] logs", logsRes.error.message);

    const kmByMember = new Map<string, number>();
    const runsByMember = new Map<string, number>();
    for (const log of (logsRes.data as { member_id: string; distance_km: number | string }[] | null) ?? []) {
      const km = Number(log.distance_km ?? 0);
      kmByMember.set(log.member_id, (kmByMember.get(log.member_id) ?? 0) + km);
      runsByMember.set(log.member_id, (runsByMember.get(log.member_id) ?? 0) + 1);
    }
    const rankedMembers: CrewMileageMemberItem[] = membersList
      .map((m) => ({
        id: m.id,
        name: m.name,
        avatarUrl: m.avatar_url ?? null,
        avatarFrame: parseCardCustomization(m.card_customization).avatarFrame,
        crewRole: m.crew_role ?? "member",
        monthlyKm: round1(kmByMember.get(m.id) ?? 0),
        runCount: runsByMember.get(m.id) ?? 0,
      }))
      .sort(
        (a, b) =>
          b.monthlyKm - a.monthlyKm ||
          b.runCount - a.runCount ||
          a.name.localeCompare(b.name, "ko"),
      );
    const totalKm = round1(rankedMembers.reduce((sum, m) => sum + m.monthlyKm, 0));
    // 월간 목표 — 이 요청의 최신 crews 행(monthly_target_km) 우선, 없으면 자동 스케일업
    const storedTargetKm = parseStoredMonthlyTargetKm(crew.monthly_target_km);
    const targetKm = resolveCrewMonthlyTargetKm(totalKm, crew.monthly_target_km);
    const crewEntryRaw = directory.entries.find((e) => e.id === crew.id) ?? null;
    // ⚙ 카드 꾸미기·월간 목표는 TTL 디렉터리 캐시 대신 이 요청의 최신 crews 행 값으로 덮어써 저장 직후 즉시 반영
    const crewEntry = withFreshCrewOverrides(crewEntryRaw, crew, totalKm);

    return (
      <div className="space-y-5">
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
            pending={(crew.approval_status ?? "approved") !== "approved"}
            hero={hero}
            crewBadges={crewBadgeTask.badges}
            crewBadgeStats={crewBadgeTask.stats}
            canManage={canManage}
            isCompetitionCrew={crewMembership?.isCompetitionCrew ?? false}
          />
        ) : null}
        <ShoeCloset initialBoard={viewerShoeBoard} />
        <CrewMileagePanel
          crewId={crew.id}
          canManage={canManage}
          monthLabel={monthLabel(monthKey)}
          totalKm={totalKm}
          initialTargetKm={targetKm}
          initialTargetIsCustom={storedTargetKm !== null}
          themeId={crewEntry?.cardCustomization.mileageTheme ?? null}
          viewerId={viewerId}
          members={rankedMembers}
          memberCount={membersList.length}
          prevMonthHref={`${base}?tab=mileage&month=${prevMonth}`}
          nextMonthHref={nextMonth <= currentMonthKey ? `${base}?tab=mileage&month=${nextMonth}` : null}
        />
      </div>
    );
  }

  /* ─────────────────────────────── 출석체크 탭 ─────────────────────────────── */
  if (activeTab === "attendance") {
    const today = todayKstDateKey();
    const mode = sp.mode === "quarter" ? "quarter" : "month";
    const period = resolveAttendancePeriod(mode, sp.att, today);

    const [directory, membersList, recentRunsRes, periodRunsRes, attendanceRes, hero, crewBadgeTask] = await Promise.all([
      getCrewDirectory(),
      getMembersByCrew(crew.id),
      db
        .from("crew_training_days")
        .select("id, schedule_date, weekday, training_summary, training_time, location_label, target_distance, target_pace")
        .eq("crew_id", crew.id)
        .eq("is_regular_run", true)
        .lte("schedule_date", today)
        .order("schedule_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(8),
      db
        .from("crew_training_days")
        .select("id, schedule_date")
        .eq("crew_id", crew.id)
        .eq("is_regular_run", true)
        .eq("is_hidden", false)
        .gte("schedule_date", period.start)
        .lte("schedule_date", period.end),
      db
        .from("crew_attendance_records")
        .select("schedule_id, member_id, attended_date, status")
        .eq("crew_id", crew.id)
        .eq("status", "attended")
        .limit(5000),
      loadRoomHeroExtras(crew),
      loadCrewBadges(db, crew),
    ]);
    if (recentRunsRes.error) console.error("[room-attendance] recent runs", recentRunsRes.error.message);
    if (periodRunsRes.error) console.error("[room-attendance] period runs", periodRunsRes.error.message);
    if (attendanceRes.error) console.error("[room-attendance] attendance", attendanceRes.error.message);

    type RegularDayRow = {
      id: string;
      schedule_date: string;
      training_summary?: string | null;
      training_time?: string | null;
      location_label?: string | null;
      target_distance?: string | null;
    };
    const recentRuns = (recentRunsRes.data as RegularDayRow[] | null) ?? [];
    const runIds = recentRuns.map((r) => r.id);
    let signups: { day_id: string; member_id: string }[] = [];
    if (runIds.length > 0) {
      const { data: signupData, error: signupError } = await db
        .from("crew_training_signups")
        .select("day_id, member_id")
        .eq("crew_id", crew.id)
        .in("day_id", runIds);
      if (signupError) console.error("[room-attendance] signups", signupError.message);
      signups = (signupData as { day_id: string; member_id: string }[] | null) ?? [];
    }
    const attendanceRows =
      (attendanceRes.data as { schedule_id: string; member_id: string; attended_date: string }[] | null) ?? [];
    const runIdSet = new Set(runIds);
    const attendedByRun = new Map<string, string[]>();
    for (const row of attendanceRows) {
      if (!runIdSet.has(row.schedule_id)) continue;
      const list = attendedByRun.get(row.schedule_id) ?? [];
      if (!list.includes(row.member_id)) list.push(row.member_id);
      attendedByRun.set(row.schedule_id, list);
    }
    const signedUpByRun = new Map<string, string[]>();
    for (const s of signups) {
      const list = signedUpByRun.get(s.day_id) ?? [];
      if (!list.includes(s.member_id)) list.push(s.member_id);
      signedUpByRun.set(s.day_id, list);
    }
    const runItems: AttendanceRunItem[] = recentRuns.map((r) => {
      const dateKey = String(r.schedule_date).slice(0, 10);
      return {
        id: r.id,
        dateKey,
        dateLabel: attendanceDateLabel(dateKey),
        weekdayLabel: "",
        summary: (r.training_summary ?? "").trim(),
        time: r.training_time ?? null,
        location: (r.location_label ?? "").trim() || null,
        targetDistance: (r.target_distance ?? "").trim() || null,
        attendedMemberIds: attendedByRun.get(r.id) ?? [],
        signedUpMemberIds: signedUpByRun.get(r.id) ?? [],
      };
    });
    const attendanceMembers: AttendanceMemberItem[] = membersList.map((m) => ({
      id: m.id,
      name: m.name,
      role: m.crew_role ?? "member",
      avatarUrl: m.avatar_url ?? null,
    }));

    // 기간(월/분기) 출석 통계 계산 — 크루장·운영진 대시보드
    const periodRuns = (periodRunsRes.data as { id: string; schedule_date: string }[] | null) ?? [];
    const periodRunIds = new Set(periodRuns.map((r) => r.id));
    const periodRunCount = periodRunIds.size;
    const memberIdSet = new Set(membersList.map((m) => m.id));
    const attendedCountByMember = new Map<string, number>();
    const lastAttendedByMember = new Map<string, string>();
    for (const row of attendanceRows) {
      if (!periodRunIds.has(row.schedule_id)) continue;
      if (!memberIdSet.has(row.member_id)) continue;
      attendedCountByMember.set(row.member_id, (attendedCountByMember.get(row.member_id) ?? 0) + 1);
      const d = String(row.attended_date ?? "").slice(0, 10);
      if (d && isDateKeyInRange(d, period.start, period.end)) {
        const prev = lastAttendedByMember.get(row.member_id);
        if (!prev || d > prev) lastAttendedByMember.set(row.member_id, d);
      }
    }
    const statRows: AttendanceStatsRow[] = membersList.map((m) => {
      const attended = attendedCountByMember.get(m.id) ?? 0;
      return {
        id: m.id,
        name: m.name,
        role: m.crew_role ?? "member",
        avatarUrl: m.avatar_url ?? null,
        attended,
        total: periodRunCount,
        rate: periodRunCount > 0 ? Math.round((attended / periodRunCount) * 100) : 0,
        lastAttended: lastAttendedByMember.get(m.id) ?? null,
      };
    });
    const totalAttendance = statRows.reduce((sum, r) => sum + r.attended, 0);
    const avgRate =
      periodRunCount > 0 && membersList.length > 0
        ? Math.round((totalAttendance / (periodRunCount * membersList.length)) * 100)
        : 0;
    const topRow =
      [...statRows].sort((a, b) => b.attended - a.attended || a.name.localeCompare(b.name, "ko"))[0] ?? null;
    const topAttender = topRow && topRow.attended > 0 ? { name: topRow.name, count: topRow.attended } : null;
    const crewEntryRaw = directory.entries.find((e) => e.id === crew.id) ?? null;
    // ⚙ 카드 꾸미기·크루원 공개 범위·월간 목표는 TTL 디렉터리 캐시 대신 이 요청의 최신 crews 행 값으로 덮어써 저장 직후 즉시 반영
    const crewEntry = withFreshCrewOverrides(crewEntryRaw, crew);

    return (
      <div className="space-y-5">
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
            pending={(crew.approval_status ?? "approved") !== "approved"}
            hero={hero}
            crewBadges={crewBadgeTask.badges}
            crewBadgeStats={crewBadgeTask.stats}
            canManage={canManage}
            isCompetitionCrew={crewMembership?.isCompetitionCrew ?? false}
          />
        ) : null}
        <CrewAttendancePanel
          crewId={crew.id}
          canManage={canManage}
          viewerId={viewerId}
          viewerName={viewerMember.name}
          todayKey={today}
          runs={runItems}
          members={attendanceMembers}
        />
        {canManage ? (
          <CrewAttendanceStats
            baseUrl={base}
            mode={period.mode}
            periodKey={period.key}
            periodLabel={period.label}
            otherMode={period.mode === "month" ? "quarter" : "month"}
            otherModeKey={period.otherModeKey}
            prevKey={period.prevKey}
            nextKey={period.nextKey}
            canNext={period.canNext}
            regularRunCount={periodRunCount}
            memberCount={membersList.length}
            avgRate={avgRate}
            totalAttendance={totalAttendance}
            topAttender={topAttender}
            rows={statRows}
          />
        ) : (
          <div
            data-testid="attendance-stats-locked"
            className="rounded-2xl border border-sky-100 bg-white px-4 py-5 text-center text-[12px] font-semibold text-slate-500"
          >
            📊 월별·분기별 출석 통계 대시보드는 <b className="text-slate-700">크루장·운영진</b>만 볼 수 있어요.
          </div>
        )}
      </div>
    );
  }

  /* ─────────────────────────────── 멤버 탭 ─────────────────────────────── */
  if (activeTab === "members") {
    const { start: monthStart, end: monthEnd } = monthRange(currentMonthKey);
    // 단순 크루 마일리지 — 이 크루 승인 크루원의 기록을 크루원 기준으로 집계(2개 크루 가입 시 양쪽 반영)
    const membersList = await getMembersByCrew(crew.id);
    const memberIds = membersList.map((m) => m.id);
    const [directory, pendingRequests, logsRes, attendanceRes, connsRes, hero, crewBadgeTask] = await Promise.all([
      getCrewDirectory(),
      canManage ? getPendingJoinRequests(crew.id) : Promise.resolve([]),
      memberIds.length > 0
        ? db
            .from("crew_mileage_logs")
            .select("member_id, distance_km, activity_date")
            .in("member_id", memberIds)
            .gte("activity_date", monthStart)
            .lte("activity_date", monthEnd)
        : Promise.resolve({ data: [] as { member_id: string; distance_km: number | string; activity_date: string }[], error: null }),
      db
        .from("crew_attendance_records")
        .select("member_id")
        .eq("crew_id", crew.id)
        .eq("status", "attended")
        .gte("attended_date", monthStart)
        .lte("attended_date", monthEnd),
      // 가민 연동 표시는 대표 크루(crew_id)가 아니라 이 크루 소속 크루원(member_id) 기준 — 2개 크루 소속 회원도 정상 표시
      memberIds.length > 0
        ? db.from("crew_garmin_connections").select("member_id").in("member_id", memberIds)
        : Promise.resolve({ data: [] as { member_id: string }[], error: null }),
      loadRoomHeroExtras(crew),
      loadCrewBadges(db, crew),
    ]);
    const allLogsRes =
      memberIds.length > 0
        ? await db
            .from("crew_mileage_logs")
            .select("member_id, distance_km")
            .in("member_id", memberIds)
        : { data: [] as { member_id: string; distance_km: number | string }[], error: null };
    const crewEntryRaw = directory.entries.find((e) => e.id === crew.id) ?? null;
    // ⚙ 카드 꾸미기·크루원 공개 범위·월간 목표는 TTL 디렉터리 캐시 대신 이 요청의 최신 crews 행 값으로 덮어써 저장 직후 즉시 반영
    const crewEntry = withFreshCrewOverrides(crewEntryRaw, crew);
    const monthly = new Map<string, number>();
    for (const log of (logsRes.data as { member_id: string; distance_km: number | string }[] | null) ?? []) {
      monthly.set(log.member_id, (monthly.get(log.member_id) ?? 0) + Number(log.distance_km ?? 0));
    }
    const total = new Map<string, number>();
    for (const log of (allLogsRes.data as { member_id: string; distance_km: number | string }[] | null) ?? []) {
      total.set(log.member_id, (total.get(log.member_id) ?? 0) + Number(log.distance_km ?? 0));
    }
    const attendanceMap = new Map<string, number>();
    for (const row of (attendanceRes.data as { member_id: string }[] | null) ?? []) {
      attendanceMap.set(row.member_id, (attendanceMap.get(row.member_id) ?? 0) + 1);
    }
    const garminIds = new Set(((connsRes.data as { member_id: string }[] | null) ?? []).map((c) => c.member_id));
    const roomMembers: RoomMemberItem[] = membersList.map((m) => ({
      id: m.id,
      name: m.name,
      avatarUrl: m.avatar_url ?? null,
      avatarFrame: parseCardCustomization(m.card_customization).avatarFrame,
      crewRole: m.crew_role,
      pb5k: m.pb_5k ?? null,
      pb10k: m.pb_10k ?? null,
      pbHalf: m.pb_half ?? null,
      pbFull: m.pb_full ?? null,
      monthlyKm: round1(monthly.get(m.id) ?? 0),
      totalKm: round1(total.get(m.id) ?? 0),
      attendanceCount: attendanceMap.get(m.id) ?? 0,
      garminConnected: garminIds.has(m.id),
      joinedAt: m.created_at,
    }));
    roomMembers.sort((a, b) => {
      const rank = (r: string) => (r === "owner" ? 0 : r === "manager" ? 1 : 2);
      return rank(a.crewRole) - rank(b.crewRole) || b.monthlyKm - a.monthlyKm || a.name.localeCompare(b.name);
    });
    return (
      <div className="space-y-5">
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
            pending={(crew.approval_status ?? "approved") !== "approved"}
            hero={hero}
            crewBadges={crewBadgeTask.badges}
            crewBadgeStats={crewBadgeTask.stats}
            canManage={canManage}
            isCompetitionCrew={crewMembership?.isCompetitionCrew ?? false}
          />
        ) : null}
        <CrewMembersPanel
          crewId={crew.id}
          members={roomMembers}
          pendingRequests={pendingRequests}
          viewerId={viewerId}
          viewerRole={viewerRole}
          canManage={canManage}
          canAssignRoles={canAssignRoles}
          viewerIsAdmin={viewerMember.platform_role === "admin"}
        />
      </div>
    );
  }

  /* ─────────────────────────────── 게시판 탭 ─────────────────────────────── */
  const [posts, directory, pendingJoinCount, hero, crewBadgeTask] = await Promise.all([
    getCrewRoomPosts({ crewId: crew.id, category, q, viewerId }),
    getCrewDirectory(),
    canManage ? getPendingJoinRequestCount(crew.id) : Promise.resolve(0),
    loadRoomHeroExtras(crew),
    loadCrewBadges(db, crew),
  ]);
  const crewEntryRaw = directory.entries.find((e) => e.id === crew.id) ?? null;
  const crewEntry = withFreshCrewOverrides(crewEntryRaw, crew);
  const boardHref = (params: { category?: string | null; q?: string | null }) => {
    const search = new URLSearchParams({ tab: "board" });
    if (params.category) search.set("category", params.category);
    if (params.q) search.set("q", params.q);
    return `${base}?${search.toString()}`;
  };

  return (
    <div className="space-y-5">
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
          pending={(crew.approval_status ?? "approved") !== "approved"}
          hero={hero}
          crewBadges={crewBadgeTask.badges}
          crewBadgeStats={crewBadgeTask.stats}
          canManage={canManage}
          isCompetitionCrew={crewMembership?.isCompetitionCrew ?? false}
        />
      ) : null}
      {canManage && pendingJoinCount > 0 ? (
        <Link
          href={`/crew?crewId=${encodeURIComponent(crew.id)}&tab=approvals#approvals`}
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

      {/* 말머리 칩(1줄 가로 슬라이드) + 보기 방식 전환 + 검색 + 글쓰기 */}
      <section className="space-y-2.5">
        <HChipStrip
          items={[
            {
              key: "all",
              href: boardHref({ q }),
              label: "전체",
              active: !category,
              testId: "room-cat-all",
            },
            ...ROOM_CATEGORIES.map((c) => ({
              key: c.id,
              href: boardHref({ category: c.id, q }),
              label: `${c.icon} ${c.label}`,
              active: category === c.id,
              testId: `room-cat-${c.id}`,
            })),
          ]}
          ariaLabel="게시판 말머리"
          testId="room-category-chips"
        />

        <div className="flex items-center justify-between gap-2">
          <BoardViewSwitch testIdPrefix="room" />
        </div>

        <form action={base} method="get" className="flex items-center gap-1.5">
          <input type="hidden" name="tab" value="board" />
          {category && <input type="hidden" name="category" value={category} />}
          <input
            name="q"
            defaultValue={q}
            className="field min-w-0 flex-1"
            placeholder="제목·내용·작성자로 검색"
            aria-label="크루방 검색"
          />
          <button type="submit" className="btn-ghost shrink-0 whitespace-nowrap !px-3">
            검색
          </button>
          {isMember ? (
            <Link
              href={`${base}/new${category ? `?category=${category}` : ""}`}
              data-testid="room-write-button"
              className="btn-primary shrink-0 whitespace-nowrap !px-3 !py-2 !text-[12.5px]"
            >
              ✏️ 글쓰기
            </Link>
          ) : null}
        </form>
      </section>

      {/* 글 목록 (기본 목록형 · 개인별 카드형 전환) */}
      <RoomBoardList
        posts={posts}
        crewId={crew.id}
        base={base}
        canManage={canManage}
        isMember={isMember}
        viewerId={viewerId}
      />
    </div>
  );
}
