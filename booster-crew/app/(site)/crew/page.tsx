import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CrewConsole } from "@/components/crew-console";
import { getSession, isCrewAdmin } from "@/lib/auth";
import { getCurrentSeason, getMembersByCrew, getSeasonLogs, getSubscriptionEvents, getTeamsByCrew } from "@/lib/data";
import { daysUntilIso } from "@/lib/kst";
import { buildMemberStats, buildTeamStats } from "@/lib/stats";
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
  const { member, crew } = session;

  if (!isCrewAdmin(member)) {
    return (
      <div className="panel mx-auto max-w-lg p-8 text-center">
        <h1 className="text-lg font-extrabold text-slate-900">크루 관리 화면은 크루장만 볼 수 있습니다</h1>
        <p className="mt-2 text-[13px] text-slate-500">
          {crew.name}의 크루장·매니저에게 권한을 요청하세요.
        </p>
        <Link href="/me" className="btn-primary mt-5">
          내 기록으로 돌아가기
        </Link>
      </div>
    );
  }

  const db = getDb();
  const current = await getCurrentSeason();
  const season = current?.season ?? null;
  const seasonPhase = current?.phase ?? null;
  const entry = current?.entries.find((e) => e.crew_id === crew.id) ?? null;

  const [teams, members, seasonLogs, events, connsRes] = await Promise.all([
    getTeamsByCrew(crew.id),
    getMembersByCrew(crew.id),
    season ? getSeasonLogs(season, crew.id) : Promise.resolve([] as CrewMileageLogRow[]),
    getSubscriptionEvents(crew.id),
    db.from("crew_garmin_connections").select("member_id").eq("crew_id", crew.id),
  ]);

  const garminMemberIds = new Set(
    ((connsRes.data as Pick<CrewGarminConnectionRow, "member_id">[]) ?? []).map((c) => c.member_id),
  );
  const teamStats = buildTeamStats({ teams, members, logs: seasonLogs });
  const memberStats = buildMemberStats({ members, logs: seasonLogs });
  const memberStatById = new Map(memberStats.map((s) => [s.member.id, s]));
  const teamTotalById = new Map(teamStats.map((t) => [t.team.id, t.totalKm]));
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://osa-booster.vercel.app";
  const trialDaysLeft = daysUntilIso(crew.trial_ends_at);

  return (
    <CrewConsole
      crew={{
        id: crew.id,
        name: crew.name,
        tagline: crew.tagline ?? "",
        color: crew.color,
        inviteCode: crew.invite_code,
        region: crew.region,
        description: crew.description ?? "",
        regularRunInfo: crew.regular_run_info ?? "",
        cardBorderStyle: crew.card_border_style,
        cardFontStyle: crew.card_font_style,
        plan: crew.plan,
        status: crew.subscription_status,
        trialEndsAt: crew.trial_ends_at,
        currentPeriodEnd: crew.current_period_end,
        cancelAtPeriodEnd: crew.cancel_at_period_end,
        trialDaysLeft,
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
      events={events.map((e) => ({
        id: e.id,
        eventType: e.event_type,
        plan: e.plan,
        note: e.note,
        createdAt: e.created_at,
      }))}
      teamTotalById={Object.fromEntries(teamTotalById)}
      justCreated={sp.created === "1"}
    />
  );
}
