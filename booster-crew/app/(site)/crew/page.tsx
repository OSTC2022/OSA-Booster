import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CrewConsole } from "@/components/crew-console";
import { CrewProfileHeader } from "@/components/crew-profile-header";
import { JoinRequestsPanel } from "@/components/join-requests-panel";
import { getSession, isApprovedMember, isCrewAdmin, isPendingCrewMember } from "@/lib/auth";
import { getCrewDirectory } from "@/lib/crew-directory";
import { normalizeExtraRegions } from "@/lib/regions";
import { getCurrentSeason, getMembersByCrew, getSeasonLogs, getTeamsByCrew } from "@/lib/data";
import { getPendingJoinRequests } from "@/lib/join-requests";
import { buildMemberStats, buildTeamStats } from "@/lib/stats";
import { resolveSiteUrl } from "@/lib/site-url";
import { getDb } from "@/lib/supabase";
import type { CrewGarminConnectionRow, CrewMileageLogRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "크루 관리" };

export default async function CrewConsolePage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login?next=/crew");
  if (isPendingCrewMember(session)) redirect("/home");
  const { member } = session;
  const crew = session.crew;
  if (!crew) redirect("/home");

  if (!isCrewAdmin(member) || !isApprovedMember(member)) {
    return (
      <div className="panel mx-auto max-w-lg p-8 text-center">
        <h1 className="text-lg font-extrabold text-slate-900">크루 관리 화면은 크루장·운영진만 볼 수 있습니다</h1>
        <p className="mt-2 text-[13px] text-slate-500">
          {crew.name}의 크루장·운영진에게 권한을 요청하세요.
        </p>
        <Link href="/me" className="btn-primary mt-5">
          내 기록으로 돌아가기
        </Link>
      </div>
    );
  }

  const db = getDb();
  // 시즌 · 팀 · 멤버 · 가민 연동 · 가입 신청 · 크루 디렉토리를 한 번에 병렬 조회
  const [current, teams, members, connsRes, pendingJoinRequests, directory] = await Promise.all([
    getCurrentSeason(),
    getTeamsByCrew(crew.id),
    getMembersByCrew(crew.id),
    db.from("crew_garmin_connections").select("member_id").eq("crew_id", crew.id),
    getPendingJoinRequests(crew.id),
    getCrewDirectory(),
  ]);
  const season = current?.season ?? null;
  const seasonPhase = current?.phase ?? null;
  const entry = current?.entries.find((e) => e.crew_id === crew.id) ?? null;
  // getCrewDirectory 가 같은 시즌을 이미 불러왔으면 캐시에서 즉시 반환된다
  const seasonLogs = season ? await getSeasonLogs(season, crew.id) : ([] as CrewMileageLogRow[]);

  const garminMemberIds = new Set(
    ((connsRes.data as Pick<CrewGarminConnectionRow, "member_id">[]) ?? []).map((c) => c.member_id),
  );
  const teamStats = buildTeamStats({ teams, members, logs: seasonLogs });
  const memberStats = buildMemberStats({ members, logs: seasonLogs });
  const memberStatById = new Map(memberStats.map((s) => [s.member.id, s]));
  const siteUrl = resolveSiteUrl();
  const crewEntry = directory.entries.find((e) => e.id === crew.id) ?? null;

  return (
    <div className="space-y-5">
      {crewEntry ? <CrewProfileHeader entry={crewEntry} windowDays={directory.windowDays} /> : null}
      <JoinRequestsPanel requests={pendingJoinRequests} />
      <CrewConsole
      crew={{
        id: crew.id,
        name: crew.name,
        tagline: crew.tagline ?? "",
        color: crew.color,
        avatarUrl: crew.avatar_url ?? "",
        coverImageUrl: crew.cover_image_url ?? "",
        inviteCode: crew.invite_code,
        region: crew.region,
        regionCity: crew.region_city ?? "",
        mainSpot: crew.main_spot ?? "",
        extraRegions: normalizeExtraRegions(crew.extra_regions),
        approvalStatus: crew.approval_status ?? "approved",
        description: crew.description ?? "",
        regularRunInfo: crew.regular_run_info ?? "",
        instagramHandle: crew.instagram_handle ?? "",
        cardBorderStyle: crew.card_border_style,
        cardFontStyle: crew.card_font_style,
        plan: crew.plan,
        status: crew.subscription_status,
        trialEndsAt: crew.trial_ends_at,
        currentPeriodEnd: crew.current_period_end,
        cancelAtPeriodEnd: crew.cancel_at_period_end,
        trialDaysLeft: null,
      }}
      siteUrl={siteUrl}
      teams={teamStats.map((t) => ({
        id: t.team.id,
        name: t.team.name,
        color: t.team.color,
        memberCount: t.memberCount,
        totalKm: t.totalKm,
      }))}
      members={members.map((m) => ({
        id: m.id,
        name: m.name,
        avatarUrl: m.avatar_url ?? null,
        phone: m.phone,
        teamId: m.team_id,
        crewRole: m.crew_role,
        joinedAt: m.created_at,
        garminConnected: garminMemberIds.has(m.id),
        totalKm: memberStatById.get(m.id)?.totalKm ?? 0,
        runCount: memberStatById.get(m.id)?.runCount ?? 0,
      }))}
      season={
        season
          ? {
              id: season.id,
              name: season.name,
              startDate: season.start_date,
              endDate: season.end_date,
              phase: seasonPhase ?? "ended",
              startsAt: season.starts_at,
              endsAt: season.ends_at,
              defaults: {
                allowedTypes: season.allowed_types,
                minDistanceKm: Number(season.min_distance_km),
                dailyMaxKm: Number(season.daily_max_km),
                weekendBonusMultiplier: Number(season.weekend_bonus_multiplier),
              },
            }
          : null
      }
      entry={
        entry
          ? {
              teamTargetKm: Number(entry.team_target_km),
              allowedTypes: entry.allowed_types,
              minDistanceKm: entry.min_distance_km === null ? null : Number(entry.min_distance_km),
              dailyMaxKm: entry.daily_max_km === null ? null : Number(entry.daily_max_km),
              weekendBonusMultiplier:
                entry.weekend_bonus_multiplier === null ? null : Number(entry.weekend_bonus_multiplier),
            }
          : null
      }
      justCreated={sp.created === "1"}
      viewerId={member.id}
      viewerRole={member.crew_role}
    />
    </div>
  );
}
