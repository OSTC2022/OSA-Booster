import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CrewAvatar } from "@/components/crew-avatar";
import { MemberBadgeMiniRow } from "@/components/badge-collection";
import { CrewBadgePills, MonthlyMileageGauge, Sub3Badge } from "@/components/crew-card";
import { crewAchievementGlow } from "@/components/crew-card-utils";
import { CrewCodeReveal } from "@/components/crew-code-reveal";
import { CrewlessHome } from "@/components/crewless-home";
import { HomeDualCarousel } from "@/components/home-dual-carousel";
import { HomeRaceList } from "@/components/home-race-list";
import { InstagramBadge } from "@/components/instagram-link";
import { MemberAvatar } from "@/components/member-avatar";
import { MyCardSocial } from "@/components/my-card-social";
import { OfficialPbCard, type OfficialPbItem } from "@/components/official-pb-card";
import { PbFlipCard } from "@/components/pb-flip-card";
import { RoomCoverEditor } from "@/components/room-cover-editor";
import { RoomHeroFlip } from "@/components/room-hero-flip";
import { cardBorderClass, cardFontClass } from "@/lib/card-styles";
import { loadMemberBadges } from "@/lib/badges-server";
import { getSession, isApprovedMember } from "@/lib/auth";
import { getCrewDirectory } from "@/lib/crew-directory";
import { getCurrentSeason, getTeamsByCrew } from "@/lib/data";
import { formatKm } from "@/lib/format";
import { getMyJoinApplications } from "@/lib/join-requests";
import { buildHomeRaces, type HomeRaceSignupSource } from "@/lib/home-races";
import { diffDateKeys, todayKstDateKey } from "@/lib/kst";
import { getMemberSocialState } from "@/lib/social";
import { featuredPbLabel, featuredPbValue, normalizeFeaturedPb, normalizePbDetails, pbDetailFor, type PbDetail } from "@/lib/pb";
import {
  formatPace,
  formatRecordTime,
  officialDistanceLabel,
  recordPaceSeconds,
  type OfficialDistanceId,
} from "@/lib/official-records";
import { CREW_APPROVAL_THRESHOLD } from "@/lib/plans";
import { resolveSiteUrl } from "@/lib/site-url";
import { loadRoomHeroExtras } from "@/lib/room-hero";
import { loadVdotGarminLogs } from "@/lib/garmin-vdot-source";
import { getDb } from "@/lib/supabase";
import { computeVdotTrainingSummary } from "@/lib/training-vdot";
import type { CrewGarminConnectionRow, CrewMemberRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "홈" };

type OfficialRecordRowLite = {
  id: string;
  distance: string;
  record_seconds: number | string;
  race_name: string;
  race_date: string | null;
  proof_url: string | null;
};

/** 공식 인증 최고 기록 정렬 순서 (Full → Half → 10K → 5K) */
const OFFICIAL_DISTANCE_ORDER: OfficialDistanceId[] = ["full", "half", "10k", "5k"];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; approved?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login?next=/home");
  const { member, crew } = session;

  if (!crew || !isApprovedMember(member)) {
    // 가입 신청 현황과 크루 디렉터리를 병렬 조회 (승인된 크루원은 이 조회를 아예 하지 않는다)
    const [myJoin, directory] = await Promise.all([
      getMyJoinApplications(member, crew),
      getCrewDirectory(),
    ]);
    return (
      <CrewlessHome
        memberName={member.name}
        memberStatus={member.join_status ?? "approved"}
        pendingCrewName={crew?.name ?? null}
        applications={myJoin.applications}
        directory={directory}
      />
    );
  }

  const db = getDb();
  const today = todayKstDateKey();
  const monthStart = `${today.slice(0, 7)}-01`;
  const pending = (crew.approval_status ?? "approved") !== "approved";
  const featuredPb = normalizeFeaturedPb(member.featured_pb);
  const myFeaturedPbValue = featuredPbValue(featuredPb, {
    pb5k: member.pb_5k,
    pb10k: member.pb_10k,
    pbHalf: member.pb_half,
    pbFull: member.pb_full,
  });

  const [current, teams, directory, membersRes, todayLogsRes, monthLogsRes, garminRes, officialRecordsRes, vdotSource, signupsRes, socialRes, badgeTask, heroTask] = await Promise.all([
    getCurrentSeason(),
    getTeamsByCrew(crew.id),
    getCrewDirectory(),
    // 구성원 수·이름만 필요 — 아바타 URL 등 무거운 필드는 내려받지 않는다
    db.from("crew_members").select("id, name, crew_role").eq("crew_id", crew.id).eq("join_status", "approved").order("created_at", { ascending: true }),
    db
      .from("crew_mileage_logs")
      .select("credited_km")
      .eq("member_id", member.id)
      .eq("activity_date", today)
      .eq("mileage_counted", true),
    db
      .from("crew_mileage_logs")
      .select("credited_km")
      .eq("member_id", member.id)
      .gte("activity_date", monthStart)
      .lte("activity_date", today)
      .eq("mileage_counted", true),
    db
      .from("crew_garmin_connections")
      .select("garmin_user_id, connected_at")
      .eq("member_id", member.id)
      .maybeSingle(),
    // 내 공식 인증 기록 전체(활성) — 공식 인증 PB 카드 + 대표 PB 달성 대회 폴백에 함께 사용
    db
      .from("crew_official_records")
      .select("id, distance, record_seconds, race_name, race_date, proof_url")
      .eq("member_id", member.id)
      .eq("status", "active")
      .order("record_seconds", { ascending: true }),
    // 가민 실제 러닝 데이터 기준 VDOT — 다른 조회와 병렬로 수집 (연동 시점 제한 없음)
    loadVdotGarminLogs(db, member),
    // 내가 참여 신청한 공용 마라톤 대회 — 대회 정보를 임베드해 1쿼리로
    db
      .from("crew_shared_marathon_signups")
      .select(
        "event_id, distances, created_at, event:crew_shared_marathons!crew_shared_marathon_signups_event_id_fkey(id, title, event_date, location_label, region, distances, status, detail_url, homepage_url, registration_url, notes, custom_labels, is_hidden)",
      )
      .eq("member_id", member.id)
      .order("created_at", { ascending: false })
      .limit(30),
    // MY CARD ❤️ 좋아요 · 🔔 구독자 수
    getMemberSocialState(member.id, member.id).catch(() => null),
    // 크루원 50종 뱃지 판정 — 병렬 조회(가민·공식기록·로그·출석·게시글·팔로워·챌린지)
    loadMemberBadges(db, { id: member.id, crew_id: crew.id, team_id: member.team_id }, today),
    // MY CREW 카드 — 크루방 히어로 카드와 같은 커버·겹침 아바타 스택·오늘 달림·지표 3칸(지역 순위·이달 출석·크루 뱃지)
    loadRoomHeroExtras(crew).catch((err) => {
      console.error("[home] room hero extras", err instanceof Error ? err.message : err);
      return null;
    }),
  ]);
  const members = ((membersRes.data as { id: string; name: string; crew_role: string }[] | null) ?? []) as Pick<
    CrewMemberRow,
    "id" | "name" | "crew_role"
  >[];

  const team = teams.find((t) => t.id === member.team_id) ?? null;
  const todayLogs = (todayLogsRes.data as { credited_km: number | string }[]) ?? [];
  const todayCount = todayLogs.length;
  const todayKm = todayLogs.reduce((sum, row) => sum + Number(row.credited_km ?? 0), 0);
  const monthLogs = (monthLogsRes.data as { credited_km: number | string }[]) ?? [];
  const monthKm = monthLogs.reduce((sum, row) => sum + Number(row.credited_km ?? 0), 0);
  let featuredPbDetail: PbDetail | null = pbDetailFor(normalizePbDetails(member.pb_details), featuredPb);
  const myOfficialRows = (officialRecordsRes.data as OfficialRecordRowLite[] | null) ?? [];
  if (!featuredPbDetail) {
    const off = myOfficialRows.find((r) => r.distance === featuredPb);
    if (off?.race_name) featuredPbDetail = { race: off.race_name, date: off.race_date ?? null };
  }

  // 공식 인증 PB 카드 — 종목별 최고 기록(FULL → HALF → 10K → 5K 순), 1건 이상일 때만 3번째 슬라이드
  const bestOfficialByDistance = new Map<string, OfficialRecordRowLite>();
  for (const row of myOfficialRows) {
    if (!bestOfficialByDistance.has(row.distance)) bestOfficialByDistance.set(row.distance, row);
  }
  const officialPbItems: OfficialPbItem[] = OFFICIAL_DISTANCE_ORDER.filter((d) => bestOfficialByDistance.has(d)).map(
    (d) => {
      const row = bestOfficialByDistance.get(d) as OfficialRecordRowLite;
      const seconds = Number(row.record_seconds);
      return {
        id: row.id,
        distance: d,
        distanceLabel: officialDistanceLabel(d),
        timeLabel: formatRecordTime(seconds),
        paceLabel: formatPace(recordPaceSeconds(d, seconds)),
        raceName: row.race_name,
        raceDateLabel: row.race_date ? String(row.race_date).slice(0, 10).replace(/-/g, ".") : "-",
        proofUrl: row.proof_url ?? null,
      } satisfies OfficialPbItem;
    },
  );
  const garminConn = (garminRes.data as Pick<CrewGarminConnectionRow, "garmin_user_id" | "connected_at"> | null) ?? null;
  const garminConnected = Boolean(garminConn);
  const vdot = computeVdotTrainingSummary({ garminLogs: vdotSource.logs, today });
  const vdotEzones = vdot ? vdot.zones.filter((z) => z.key === "E" || z.key === "T") : [];
  // 크루원 50종 뱃지 — MY CARD 에 획득 N / 50 + 상위 등급 대표 획득 뱃지(최대 3개) 표시
  const { badges: myBadges } = badgeTask;
  const myBadgeEarned = myBadges.filter((b) => b.earned).length;

  const season = current?.season ?? null;
  const phase = current?.phase ?? null;
  const entry = current?.entries.find((e) => e.crew_id === crew.id) ?? null;
  const myEntry = directory.entries.find((e) => e.id === crew.id) ?? null;
  const mySeasonKm = myEntry?.seasonTotalKm ?? 0;
  const mySeasonRank = myEntry?.seasonRank ?? null;
  const approvalCount = members.length;
  const approvalPct = Math.min(100, Math.round((approvalCount / CREW_APPROVAL_THRESHOLD) * 100));
  const inviteLink = `${resolveSiteUrl()}/login?code=${crew.invite_code}`;

  let ddayLabel = "";
  let rankLabel = "";
  if (season) {
    if (phase === "scheduled") {
      ddayLabel = `시작 D-${Math.max(0, diffDateKeys(today, season.start_date))}`;
      rankLabel = entry ? "우리 크루 참전 예정" : "이번 시즌 미참전";
    } else if (phase === "active") {
      const left = diffDateKeys(today, season.end_date);
      ddayLabel = left <= 0 ? "D-DAY" : `D-${left}`;
      if (mySeasonRank) {
        rankLabel = `우리 크루 ${mySeasonRank}위 / ${directory.seasonCrewCount}개 크루`;
      } else {
        rankLabel = entry ? "우리 크루 참전 중" : "이번 시즌 미참전";
      }
    } else {
      ddayLabel = "종료";
      rankLabel = mySeasonRank ? `최종 ${mySeasonRank}위` : entry ? "참전 완료" : "이번 시즌 미참전";
    }
  }

  const hasAccount = Boolean(member.username && member.password_hash);
  const roleLabel = member.crew_role === "owner" ? "크루장" : member.crew_role === "manager" ? "운영진" : null;

  // 최근 참가 대회 · 시즌 목록 바 (크루대항전 / 메이저 / 일반 색상 구분 + 상세 모달)
  type RawSignupRow = {
    event_id: string;
    distances: string[] | null;
    event: HomeRaceSignupSource["event"] | HomeRaceSignupSource["event"][] | null;
  };
  const signupSources: HomeRaceSignupSource[] = ((signupsRes.data as RawSignupRow[] | null) ?? []).map((r) => ({
    eventId: r.event_id,
    distances: r.distances ?? null,
    event: Array.isArray(r.event) ? (r.event[0] ?? null) : (r.event ?? null),
  }));
  const homeRaces = buildHomeRaces({
    today,
    season: season
      ? {
          id: season.id,
          name: season.name,
          startDate: season.start_date,
          endDate: season.end_date,
          phase: phase ?? "ended",
          ddayLabel,
          rankLabel,
          seasonCrewCount: directory.seasonCrewCount,
          mySeasonRank,
        }
      : null,
    signups: signupSources,
    officialRecords: myOfficialRows,
    maxItems: 5,
  });
  const mySocial = socialRes ?? { likeCount: 0, likedByMe: false, subscriberCount: 0, subscribedByMe: false, isSelf: true }; 

  // MY CREW 카드 — 광장·크루방과 동일한 크루장 꾸미기(테두리·글씨체·목표 달성 글로우·대표사진·뱃지)
  const myCrewBorderClass = myEntry?.borderClass ?? cardBorderClass(crew.card_border_style);
  const myCrewFontClass = myEntry?.fontClass ?? cardFontClass(crew.card_font_style);
  const myCrewGlow = myEntry ? crewAchievementGlow(myEntry) : null;

  // MY CREW 카드 — 크루방 히어로 카드와 같은 데이터(커버 사진·아바타 스택·오늘 달림·지표 3칸)
  const hero = heroTask ?? {
    coverImageUrl: crew.cover_image_url ?? null,
    regionRank: 1,
    regionCrewCount: 1,
    nationalRank: 1,
    nationalCrewCount: 1,
    monthlyAttendanceCount: 0,
    memberBadgeTotal: 0,
    nextRegularRun: null,
    todayRunnerCount: 0,
    memberAvatars: [] as { id: string; name: string; avatarUrl: string | null }[],
  };
  const myAvatarUrl = member.avatar_url ?? null;
  /** MY CARD 배경·뒷면 카드 배경 사진 — 프로필 원(avatar_url)과 별개. 없으면 아바타를 배경/뒷면에 절대 쓰지 않는다 */
  const myCardCoverUrl = member.cover_photo_url ?? null;
  const canManageCrew = member.crew_role === "owner" || member.crew_role === "manager";
  const memberCountValue = myEntry?.memberCount ?? members.length;
  const crewRegionKey = myEntry?.region ?? crew.region;
  const crewRankAlone = hero.regionCrewCount <= 1 && hero.regionRank === 1;
  const crewRegionRankValue = crewRankAlone ? `${crewRegionKey} 1위` : `${hero.regionRank}위`;
  const crewRegionRankSub = crewRankAlone
    ? `전국 ${hero.nationalRank}위 · ${hero.nationalCrewCount}크루`
    : `${crewRegionKey} ${hero.regionCrewCount}크루 · 전국 ${hero.nationalRank}위`;
  const crewHeroStats = [
    {
      key: "region-rank",
      icon: "🏅",
      label: "지역 순위",
      value: crewRegionRankValue,
      sub: crewRegionRankSub,
      title: `${crewRegionKey} ${hero.regionRank}위 / ${hero.regionCrewCount}크루 · 전국 ${hero.nationalRank}위 / ${hero.nationalCrewCount}크루 (이번 달 마일리지 기준)`,
      testId: "home-crew-stat-region-rank",
    },
    {
      key: "monthly-attendance",
      icon: "✅",
      label: "이달 출석",
      value: `${hero.monthlyAttendanceCount}회`,
      sub: "정기런 출석 인정",
      title: "이번 달(KST) 정기런 출석 인정 총 횟수",
      testId: "home-crew-stat-monthly-attendance",
    },
    {
      key: "member-badges",
      icon: "🎖️",
      label: "크루 뱃지",
      value: `총 ${hero.memberBadgeTotal}개`,
      sub: `크루원 ${memberCountValue}명 합계`,
      title: "크루원 전체가 획득한 뱃지 수 합계",
      testId: "home-crew-stat-member-badges",
    },
  ];

  return (
    <div className="space-y-5">
      {sp.welcome === "1" && !pending && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12.5px] leading-relaxed text-emerald-800">
          🎉 환영합니다! <b>{crew.name}</b> 크루가 개설되었습니다. 크루 코드는 아래 내 크루 카드와 크루방에서 확인할 수
          있어요.
        </div>
      )}
      {sp.approved === "1" && !pending && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12.5px] leading-relaxed font-semibold text-emerald-800">
          🎉 <b>{crew.name}</b> 크루가 정식 승인되었습니다! 이제 광장·대항전·다른 크루 둘러보기에 노출됩니다.
        </div>
      )}

      {/* 개설 승인 대기 — 코드로 10명이 모이면 자동 승인 */}
      {pending && (
        <section
          id="approval-status"
          className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-sky-50 p-5 shadow-soft sm:p-6"
        >
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">⏳ 개설 승인 대기 중</span>
            <span className="rounded-full bg-white px-2.5 py-1 text-slate-700">
              현재 {approvalCount} / {CREW_APPROVAL_THRESHOLD}명
            </span>
          </div>
          <h2 className="mt-3 text-lg leading-snug font-extrabold tracking-tight text-slate-900 sm:text-xl">
            크루 개설 승인 대기 중 (현재 {approvalCount} / {CREW_APPROVAL_THRESHOLD}명) — 크루 코드로{" "}
            {CREW_APPROVAL_THRESHOLD}명이 모이면 자동으로 정식 승인됩니다!
          </h2>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-amber-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
              style={{ width: `${approvalPct}%` }}
            />
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
              <div className="text-[10px] font-bold text-blue-600">크루 초대 (크루 코드·링크는 버튼을 눌러 복사)</div>
              <div className="mt-1.5">
                <CrewCodeReveal
                  code={crew.invite_code}
                  inviteLink={inviteLink}
                  testIdPrefix="home-pending-code"
                  buttonClassName="btn-primary !px-3.5 !py-2 !text-[12.5px]"
                />
              </div>
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-sky-100 bg-white p-3.5">
            <div className="text-[11px] font-bold text-slate-500">현재 합류 대기자 명단 ({approvalCount}명)</div>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {members.map((m) => (
                <li
                  key={m.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-sky-100 bg-sky-50 px-2.5 py-1 text-[12px] font-bold text-slate-800"
                >
                  {m.name}
                  {m.crew_role === "owner" && (
                    <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">크루장</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed text-slate-500">
            승인 전까지는 다른 크루 둘러보기 · 광장 크루 탐색 · 대항전 랭킹 · 대항전 참전에 노출되지 않습니다. 크루
            코드로 {CREW_APPROVAL_THRESHOLD}명이 모이면 자동으로 정식 승인됩니다.
          </p>
        </section>
      )}

      {/* 상단 — 듀얼 카드: 데스크톱 왼쪽 MY CARD · 오른쪽 MY CREW / 모바일 좌우 스와이프 캐러셀(첫 카드 = MY CARD) */}
      <HomeDualCarousel
        officialPbCard={
          officialPbItems.length > 0 ? (
            <OfficialPbCard
              hero={officialPbItems[0]}
              others={officialPbItems.slice(1)}
              memberName={member.name}
              crewName={crew.name}
            />
          ) : null
        }
        crewCard={
        <article
          data-testid="home-my-crew-card"
          data-achieved-glow={myCrewGlow ?? "false"}
          data-crew-border={myCrewBorderClass}
          data-crew-font={myCrewFontClass}
          data-has-cover={hero.coverImageUrl ? "true" : "false"}
          className={`crew-card ${myCrewBorderClass} ${myCrewGlow ? `crew-card-glow crew-card-glow--${myCrewGlow}` : ""} relative flex w-full flex-1 flex-col overflow-hidden !p-0 [perspective:1600px]`}
        >
          <span
            className="absolute inset-x-0 top-0 z-10 h-1.5"
            style={{ background: `linear-gradient(90deg, ${crew.color}, #3b82f6)` }}
            aria-hidden="true"
          />
          <RoomHeroFlip
            testIdPrefix="home-my-crew"
            className="flex flex-1 flex-col"
            innerClassName="flex flex-1 flex-col"
            frontClassName="flex flex-1 flex-col"
            flipAriaLabel="카드 뒤집기"
            flipTitle="뒤집어서 크루 단체사진(커버) 풀블리드로 보기"
            backAriaLabel="앞면으로 돌아가기"
            front={
              <>
                {/* 은은한 크루 단체사진 커버 + 가독성 스크림 (크루방 히어로 카드와 동일한 풍부한 스타일) */}
                {hero.coverImageUrl ? (
                  <div className="pointer-events-none absolute inset-0" aria-hidden="true" data-testid="home-my-crew-cover">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={hero.coverImageUrl}
                      alt=""
                      className="h-full w-full object-cover object-center"
                    />
                    <div className="room-hero-cover-scrim absolute inset-0" />
                  </div>
                ) : (
                  <>
                    <div
                      className="pointer-events-none absolute inset-x-0 top-1.5 h-28"
                      style={{ background: `linear-gradient(135deg, ${crew.color}22, transparent 72%)` }}
                      aria-hidden="true"
                    />
                    <div className="pointer-events-none absolute -top-24 -right-20 h-56 w-56 rounded-full bg-sky-100 blur-3xl" aria-hidden="true" />
                  </>
                )}

                {/* MY CARD 와 동일한 패딩(p-5 / sm:p-6)·상단 액션 행(30px)으로 아바타·라인을 픽셀 단위 정렬 */}
                <div className="relative flex flex-1 flex-col p-5 sm:p-6">
                  {/* 상단 액션 행 — 우측 `↻` 아이콘 전용 플립 버튼(32px) 자리를 비워 두고 크루 코드·입장 링크를 오른쪽 정렬 */}
                  <div
                    className="flex min-h-[30px] items-center justify-end pr-[44px]"
                    data-testid="home-crew-action-row"
                  >
                    <CrewCodeReveal
                      code={crew.invite_code}
                      inviteLink={inviteLink}
                      testIdPrefix="home-crew-code"
                      label="🔑 크루 코드"
                      linkLabel="🔗 입장 링크"
                      className="justify-end"
                      buttonClassName="inline-flex h-[30px] items-center rounded-lg border border-sky-200 bg-white/95 px-2.5 text-[11px] font-extrabold leading-none text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700"
                      linkButtonClassName="inline-flex h-[30px] items-center rounded-lg border border-sky-200 bg-white/95 px-2.5 text-[11px] font-extrabold leading-none text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700"
                    />
                  </div>
                  <div className="mt-3 flex items-start gap-3">
                    <CrewAvatar name={crew.name} color={crew.color} avatarUrl={myEntry?.avatarUrl ?? crew.avatar_url ?? null} size={56} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10.5px] font-extrabold tracking-[0.2em] text-blue-600" data-testid="home-crew-label">MY CREW</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Link
                          href={`/crews/${crew.id}/room`}
                          data-testid="home-my-crew-name-link"
                          title="우리 크루방으로 이동"
                          className={`min-w-0 max-w-full truncate text-[22px] font-extrabold tracking-tight text-slate-900 transition-colors hover:text-blue-700 hover:underline sm:text-[24px] ${myCrewFontClass}`}
                        >
                          {crew.name}
                        </Link>
                        {team && (
                          <span
                            className="rounded-full px-2.5 py-1 text-[11px] font-bold"
                            style={{ background: `${team.color}1f`, color: team.color }}
                          >
                            {team.name}
                          </span>
                        )}
                        {roleLabel && (
                          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
                            {roleLabel}
                          </span>
                        )}
                      </div>
                      <p className={`mt-1 text-[12.5px] text-slate-500 ${myCrewFontClass}`}>{crew.tagline ?? "같이 달리는 사람들"}</p>
                      <p className="mt-0.5 text-[12px] text-slate-600">
                        안녕하세요, <b className="font-bold text-slate-900">{member.name}</b>님
                        {team ? ` · 내 팀 ${team.name}` : " · 내 팀 미배정"}
                      </p>

                      {/* 크루원 + 겹침 아바타 스택 + ● 오늘 N명 달림 (크루방 히어로 카드와 동일) */}
                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5" data-testid="home-crew-members">
                        <div className="flex items-end gap-1.5">
                          <span className="text-[17px] leading-none font-extrabold tabular-nums text-slate-900">
                            {memberCountValue}명
                          </span>
                          <span className="text-[11px] leading-none font-bold text-slate-400">크루원</span>
                        </div>
                        {hero.memberAvatars.length > 0 ? (
                          <div
                            className="flex items-center"
                            data-testid="home-crew-avatar-stack"
                            title={hero.memberAvatars.map((m) => m.name).join(", ")}
                          >
                            <div className="flex -space-x-2">
                              {hero.memberAvatars.slice(0, 5).map((m, i) => (
                                <MemberAvatar
                                  key={m.id}
                                  name={m.name}
                                  avatarUrl={m.avatarUrl}
                                  size={24}
                                  testId={`home-crew-avatar-${i}`}
                                />
                              ))}
                              {hero.memberAvatars.length > 5 ? (
                                <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-100 px-1 text-[9.5px] font-extrabold text-slate-500 ring-2 ring-white">
                                  +{hero.memberAvatars.length - 5}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        ) : null}
                        {hero.todayRunnerCount > 0 ? (
                          <span
                            data-testid="home-crew-today-runners"
                            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-1 text-[10.5px] leading-none font-extrabold text-emerald-700 ring-1 ring-emerald-200"
                          >
                            <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                              <span className="absolute inline-flex h-full w-full animate-live-pulse rounded-full bg-emerald-500" />
                              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            </span>
                            오늘 {hero.todayRunnerCount}명 달림
                          </span>
                        ) : null}
                        {myEntry && myEntry.sub3Count > 0 ? <Sub3Badge count={myEntry.sub3Count} compact /> : null}
                      </div>
                      {crew.instagram_handle ? (
                        <div className="mt-1.5">
                          <InstagramBadge handle={crew.instagram_handle} testId="home-my-crew-instagram" stopPropagation />
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {myEntry ? (
                    <div className="relative mt-4 rounded-2xl border border-sky-100 bg-white/85 px-3.5 py-3 backdrop-blur-sm">
                      <MonthlyMileageGauge km={myEntry.monthlyKm} targetKm={myEntry.monthlyTargetKm} />
                    </div>
                  ) : null}

                  {/* 미니 지표 3칸 — 지역 순위 · 이달 출석 · 크루 뱃지 (크루방 히어로 카드와 동일) */}
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5" data-testid="home-crew-stats">
                    {crewHeroStats.map((s) => (
                      <div
                        key={s.key}
                        data-testid={s.testId}
                        title={s.title}
                        className="min-w-0 rounded-xl border border-sky-100 bg-white/85 px-1.5 py-2 text-center backdrop-blur-sm"
                      >
                        <div className="truncate text-[9.5px] leading-none font-bold text-slate-500">
                          {s.icon} {s.label}
                        </div>
                        <div className="mt-1 truncate text-[14px] leading-none font-extrabold tracking-tight text-slate-900 tabular-nums">
                          {s.value}
                        </div>
                        <div className="mt-1 truncate text-[9px] leading-none font-semibold text-slate-400">{s.sub}</div>
                      </div>
                    ))}
                  </div>

                  {/* 지역 · 시즌 한 줄 + (크루장·운영진만) 커버 사진 편집 */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5" data-testid="home-crew-meta-row">
                    <span className="rounded-full border border-sky-100 bg-white/85 px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap text-slate-600">
                      📍 {myEntry?.regionCity ? `${myEntry.region} ${myEntry.regionCity}` : (myEntry?.region ?? crew.region)}
                      {(myEntry?.extraRegions ?? []).length > 0 ? ` 외 ${(myEntry?.extraRegions ?? []).length}곳` : ""}
                    </span>
                    <span className="rounded-full border border-sky-100 bg-white/85 px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap text-slate-600">
                      🏁 이번 시즌 {formatKm(mySeasonKm)}km{mySeasonRank ? ` · ${mySeasonRank}위` : ""}
                    </span>
                    {canManageCrew ? (
                      <span className="ml-auto inline-flex shrink-0">
                        <RoomCoverEditor
                          crewId={crew.id}
                          hasCover={Boolean(hero.coverImageUrl)}
                          testIdPrefix="home-crew"
                        />
                      </span>
                    ) : null}
                  </div>

                  {myEntry && myEntry.badges.length > 0 ? <CrewBadgePills badges={myEntry.badges} max={4} /> : null}
                </div>
              </>
            }
            back={
              hero.coverImageUrl ? (
                <div className="absolute inset-0" data-testid="home-my-crew-back-cover">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={hero.coverImageUrl}
                    alt={`${crew.name} 크루 단체사진`}
                    className="absolute inset-0 h-full w-full object-cover object-center"
                  />
                </div>
              ) : (
                <div
                  data-testid="home-my-crew-back-empty"
                  className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-sky-100 via-white to-blue-50 px-4 text-center"
                >
                  <span className="text-[28px] leading-none" aria-hidden="true">
                    🖼️
                  </span>
                  <p className="text-[13px] font-extrabold text-slate-700">등록된 커버 사진이 없어요</p>
                  <p className="text-[11px] leading-relaxed font-semibold text-slate-500">
                    크루장·운영진이 크루 단체사진을 올리면 카드 뒷면에 크게 보입니다.
                  </p>
                  {canManageCrew ? (
                    <span className="mt-1 inline-flex">
                      <RoomCoverEditor
                        crewId={crew.id}
                        hasCover={false}
                        testIdPrefix="home-crew-back"
                        label="📷 커버 사진 등록"
                      />
                    </span>
                  ) : null}
                </div>
              )
            }
          />
        </article>
        }
        myCard={
        <article
          data-testid="home-my-card"
          data-has-cover={myCardCoverUrl ? "true" : "false"}
          data-has-avatar={myAvatarUrl ? "true" : "false"}
          className="panel relative flex w-full flex-1 flex-col overflow-hidden !p-0 [perspective:1600px]"
        >
          <span
            className="absolute inset-x-0 top-0 z-10 h-1.5"
            style={{ background: "linear-gradient(90deg, #2563eb, #38bdf8)" }}
            aria-hidden="true"
          />
          <RoomHeroFlip
            testIdPrefix="home-my-card"
            className="flex flex-1 flex-col"
            innerClassName="flex flex-1 flex-col"
            frontClassName="flex flex-1 flex-col"
            flipAriaLabel="카드 뒤집기"
            flipTitle="뒤집어서 카드 배경 사진 보기"
            backAriaLabel="앞면으로 돌아가기"
            front={
              <>
                {/* 카드 배경 사진이 있을 때만 은은하게 블러 배경으로 깔아 감성 업 — 흰색 소프트 스크림으로 가독성 유지 */}
                {myCardCoverUrl ? (
                  <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" data-testid="home-my-card-cover">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={myCardCoverUrl}
                      alt=""
                      className="h-full w-full scale-110 object-cover object-center opacity-60 blur-[16px] saturate-125"
                    />
                    <div className="my-card-cover-scrim absolute inset-0" />
                  </div>
                ) : (
                  /* 카드 배경 사진이 없을 때 — 깔끔한 블루톤 라이트 기본 카드 배경 (프로필 원 사진은 쓰지 않는다) */
                  <div
                    className="pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-br from-sky-50 via-white to-blue-50"
                    aria-hidden="true"
                    data-testid="home-my-card-default-bg"
                  >
                    <div className="absolute inset-x-0 top-1.5 h-28 bg-gradient-to-br from-blue-100/70 via-sky-50/40 to-transparent" />
                    <div className="absolute -right-16 -top-20 h-48 w-48 rounded-full bg-blue-100/70 blur-3xl" />
                    <div className="absolute -left-14 bottom-0 h-40 w-40 rounded-full bg-sky-100/70 blur-3xl" />
                  </div>
                )}
                <div className="relative flex flex-1 flex-col p-5 sm:p-6">
                  <div className="relative flex flex-1 flex-col">
            {/* 상단 액션 행 — MY CREW 의 크루 코드/입장 링크 행과 같은 높이(30px)·같은 여백(pr-[44px])으로 아바타·라인을 맞춘다 */}
            <div className="flex min-h-[30px] items-center justify-end pr-[44px]" data-testid="home-my-card-action-row">
              <MyCardSocial
                memberId={member.id}
                initialLikeCount={mySocial.likeCount}
                initialLikedByMe={mySocial.likedByMe}
                subscriberCount={mySocial.subscriberCount}
              />
            </div>
            <div className="mt-3 flex items-start gap-3">
              <MemberAvatar
                name={member.name}
                avatarUrl={member.avatar_url ?? null}
                size={56}
                testId="home-my-avatar"
              />
              <div className="min-w-0 flex-1">
                <div className="text-[10.5px] font-extrabold tracking-[0.2em] text-blue-600" data-testid="home-my-label">MY CARD</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Link
                    href="/ranking"
                    data-testid="home-my-name-link"
                    title="개인전 공식기록 랭킹으로 이동"
                    className="text-[22px] font-extrabold tracking-tight text-slate-900 transition-colors hover:text-blue-700 hover:underline sm:text-[24px]"
                  >
                    {member.name}
                  </Link>
                  {roleLabel && (
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10.5px] font-bold text-blue-700">
                      {roleLabel}
                    </span>
                  )}
                  {team && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[10.5px] font-bold"
                      style={{ background: `${team.color}1f`, color: team.color }}
                    >
                      {team.name}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[12px] text-slate-500">
                  {member.bio ? `“${member.bio}”` : "한 줄 소개는 계정 설정에서 채울 수 있어요"}
                </p>
                {member.instagram_handle ? (
                  <a
                    href={`https://www.instagram.com/${member.instagram_handle}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="home-my-instagram"
                    className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-pink-200 bg-pink-50 px-2.5 py-1 text-[11.5px] font-extrabold text-pink-600 transition-colors hover:bg-pink-100"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="5" />
                      <circle cx="12" cy="12" r="4" />
                      <circle cx="17.5" cy="6.5" r="0.9" fill="currentColor" stroke="none" />
                    </svg>
                    @{member.instagram_handle}
                  </a>
                ) : null}
              </div>
            </div>

            <div className="mt-4">
              <PbFlipCard
                testId="home-featured-pb"
                label={featuredPbLabel(featuredPb)}
                value={myFeaturedPbValue}
                detail={featuredPbDetail}
              />
            </div>

            <div className="mt-3 rounded-2xl border border-sky-100 bg-sky-50/60 px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-500">
                <span>마일리지</span>
                <span className="text-slate-400">이번 달 › 오늘</span>
              </div>
              <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div>
                  <div className="text-[10.5px] font-bold text-slate-500">이번 달 마일리지</div>
                  <div data-testid="home-month-km" className="mt-0.5 text-[22px] leading-none font-extrabold text-blue-600">
                    {formatKm(monthKm)}
                    <span className="ml-0.5 text-[11.5px] font-bold text-slate-500">km</span>
                  </div>
                </div>
                <span className="text-[18px] font-extrabold text-sky-300" aria-hidden="true">
                  ›
                </span>
                <div className="text-right">
                  <div className="text-[10.5px] font-bold text-slate-500">오늘 마일리지</div>
                  <div data-testid="home-today-km" className="mt-0.5 text-[22px] leading-none font-extrabold text-emerald-600">
                    {formatKm(todayKm)}
                    <span className="ml-0.5 text-[11.5px] font-bold text-slate-500">km</span>
                  </div>
                </div>
              </div>
              <div className="mt-1.5 text-[11px] text-slate-500">
                {todayCount > 0
                  ? `✓ 오늘 ${todayCount}회 기록 완료`
                  : garminConnected
                    ? "가민 연동됨 · 오늘 기록 전"
                    : "오늘은 아직 기록이 없어요"}
              </div>
            </div>

            {/* 가민 실제 러닝 데이터 기준 내 VDOT — MY CARD 하단 컴팩트 박스 */}
            {vdot ? (
              <Link
                href="/me"
                data-testid="home-vdot-card"
                className="mt-3 block rounded-2xl border border-blue-200 bg-blue-50/70 px-3.5 py-3 transition-colors hover:bg-blue-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-blue-700">
                    📐 내 VDOT{" "}
                    <span className="font-semibold text-blue-500">
                      · {vdot.isFallback ? "보유 가민 기록 기반 참고치" : "가민 최근 90일 실제 러닝 기준"}
                    </span>
                  </span>
                  <span className="shrink-0 text-[10.5px] font-bold text-blue-600">훈련 페이스 →</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-end gap-x-3 gap-y-1.5">
                  <div className="flex items-baseline gap-1.5">
                    <span
                      data-testid="home-vdot-value"
                      className="font-mono text-[26px] leading-none font-extrabold tracking-tight text-blue-700"
                    >
                      {vdot.vdotLabel}
                    </span>
                    <span className="text-[11.5px] font-extrabold text-blue-600">VDOT · {vdot.level}</span>
                  </div>
                  {vdotEzones.map((z) => (
                    <span
                      key={z.key}
                      data-testid={`home-vdot-zone-${z.key}`}
                      className="inline-flex items-center gap-1 rounded-full border border-blue-100 bg-white px-2 py-0.5 text-[10.5px] font-bold text-slate-700"
                    >
                      <span className="font-extrabold text-blue-600">{z.key}</span>
                      <span className="font-mono">
                        {z.fastPace} ~ {z.slowPace}
                      </span>
                    </span>
                  ))}
                </div>
              </Link>
            ) : (
              <Link
                href="/me"
                data-testid="home-vdot-empty"
                className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-dashed border-sky-200 bg-sky-50/50 px-3.5 py-3 transition-colors hover:bg-sky-50"
              >
                <span className="text-[11.5px] font-bold text-slate-600">
                  ⌚ 가민 연동 시 최근 러닝 기준 VDOT 자동 계산
                </span>
                <span className="shrink-0 text-[10.5px] font-bold text-blue-600">/me →</span>
              </Link>
            )}

            {/* 크루원 50종 뱃지 — 획득 N / 50 + 상위 등급 대표 획득 뱃지 최대 3개 미니 칩 */}
            {myBadgeEarned > 0 && (
              <Link
                href="/me#badges"
                data-testid="home-my-badges"
                className="mt-3 block rounded-2xl border border-sky-100 bg-sky-50/50 px-3.5 py-2.5 transition-colors hover:bg-sky-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-slate-600">
                    🏅 내 뱃지 · 획득 <b className="text-blue-700">{myBadgeEarned}</b> / {myBadges.length}
                  </span>
                  <span className="shrink-0 text-[10.5px] font-bold text-blue-600">전체 보기 ›</span>
                </div>
                <div className="mt-1.5">
                  <MemberBadgeMiniRow badges={myBadges} max={3} testId="home-badges-mini" />
                </div>
              </Link>
            )}
                  </div>
                </div>
              </>
            }
            back={
              myCardCoverUrl ? (
                <div className="absolute inset-0" data-testid="home-my-card-photo-back">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={myCardCoverUrl}
                    alt={`${member.name} 카드 배경 사진`}
                    className="absolute inset-0 h-full w-full object-cover object-center"
                  />
                </div>
              ) : (
                <div
                  data-testid="home-my-card-photo-back-empty"
                  className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-sky-100 via-white to-blue-50 px-4 text-center"
                >
                  <span className="text-[28px] leading-none" aria-hidden="true">
                    🖼️
                  </span>
                  <p className="text-[13px] font-extrabold text-slate-700">카드 배경 사진이 없어요</p>
                  <p className="text-[11px] leading-relaxed font-semibold text-slate-500">
                    카드 배경 사진을 올리면 MY CARD 앞면에 은은하게 깔리고, 뒤집었을 때 사진이 크게 보입니다.
                  </p>
                  <Link
                    href="/account#cover-photo"
                    data-testid="home-my-card-cover-upload-link"
                    className="mt-1 inline-flex items-center gap-1 rounded-full bg-blue-600 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-sm transition hover:bg-blue-700"
                  >
                    + 카드 배경 사진 올리기
                  </Link>
                </div>
              )
            }
          />
        </article>
        }
      />

      {!hasAccount && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-[12px] text-slate-700">
          아직 아이디·비밀번호를 등록하지 않았어요.{" "}
          <Link href="/account#account" className="font-bold text-blue-700 hover:underline">
            계정 설정에서 등록하기 →
          </Link>
        </div>
      )}

      {/* 중단 — 크루대항전 · 최근 참가 대회 · 시즌 목록 바 (색상 3분류 + 탭하면 상세 모달) */}
      {pending ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-white px-4 py-3.5 text-[13px] font-bold text-slate-700">
          크루 개설 승인이 완료되면 대항전에 참전할 수 있어요
          <span className="shrink-0 text-[12px] font-semibold text-slate-400">승인 후 참전 가능</span>
        </div>
      ) : (
        <HomeRaceList items={homeRaces} />
      )}

    </div>
  );
}
