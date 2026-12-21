import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { MeView } from "@/components/me-view";
import { MyJoinApplications } from "@/components/my-join-applications";
import { getSession, isApprovedMember } from "@/lib/auth";
import { getCurrentSeason, getMembersByCrew, getSeasonLogs, getTeamsByCrew } from "@/lib/data";
import { getMyJoinApplications } from "@/lib/join-requests";
import { todayKstDateKey } from "@/lib/kst";
import { resolveRules } from "@/lib/rules";
import { buildMemberStats } from "@/lib/stats";
import { getDb } from "@/lib/supabase";
import type { CrewGarminConnectionRow, CrewMileageLogRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "내 기록" };

export default async function MePage({
  searchParams,
}: {
  searchParams: Promise<{ garmin?: string; reason?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login?next=/me");
  const { member } = session;
  const crew = session.crew;

  // 무소속 회원·가입 승인 대기 회원 — 기본 정보·프로필·계정 수정 + 가입 신청 현황
  if (!crew || !isApprovedMember(member)) {
    const myJoin = await getMyJoinApplications(member, crew);
    const placeholderCrew = {
      id: "",
      name: member.join_status === "pending" && crew ? `${crew.name} · 승인 대기` : crew ? `${crew.name} · 승인 대기` : "무소속",
      color: crew?.color ?? "#2563eb",
      inviteCode: "",
    };
    return (
      <div className="space-y-5">
        <MyJoinApplications
          items={myJoin.applications}
          canApply={isApprovedMember(member)}
          showApplyForm={!crew}
        />
        <MeView
          today={todayKstDateKey()}
          crewless
          otherMemberCount={0}
          member={{
            name: member.name,
            phone: member.phone,
            crewRole: member.crew_role,
            platformRole: member.platform_role,
          }}
          info={{
            birthDate6: member.birth_date6 ?? "",
            genderDigit: member.gender_digit ?? "",
            address: member.address ?? "",
            email: member.email ?? "",
          }}
          crew={placeholderCrew}
          team={null}
          garmin={{ connected: false, connectedAt: null, garminUserId: null }}
          season={null}
          summary={{ totalKm: 0, runCount: 0, rank: null, memberCount: 0 }}
          records={[]}
          banner={null}
          profile={{
            bio: member.bio ?? "",
            pb5k: member.pb_5k ?? "",
            pb10k: member.pb_10k ?? "",
            pbHalf: member.pb_half ?? "",
            pbFull: member.pb_full ?? "",
          }}
          account={{
            username: member.username ?? "",
            hasPassword: Boolean(member.password_hash),
          }}
        />
      </div>
    );
  }

  const db = getDb();
  const current = await getCurrentSeason();
  const season = current?.season ?? null;
  const seasonPhase = current?.phase ?? null;
  const entry = current?.entries.find((e) => e.crew_id === crew.id) ?? null;

  const [teams, members, seasonLogs, connRes, myLogsRes] = await Promise.all([
    getTeamsByCrew(crew.id),
    getMembersByCrew(crew.id),
    season ? getSeasonLogs(season, crew.id) : Promise.resolve([] as CrewMileageLogRow[]),
    db
      .from("crew_garmin_connections")
      .select("garmin_user_id, connected_at, permissions")
      .eq("member_id", member.id)
      .maybeSingle(),
    db
      .from("crew_mileage_logs")
      .select("*")
      .eq("member_id", member.id)
      .order("activity_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  const conn = (connRes.data as Pick<CrewGarminConnectionRow, "garmin_user_id" | "connected_at" | "permissions"> | null) ?? null;
  const team = teams.find((t) => t.id === member.team_id) ?? null;
  const memberStats = buildMemberStats({ members, logs: seasonLogs });
  const myStat = memberStats.find((s) => s.member.id === member.id);
  const myRank = memberStats.findIndex((s) => s.member.id === member.id) + 1;
  const rules = season ? resolveRules(season, entry) : null;

  return (
    <MeView
      today={todayKstDateKey()}
      otherMemberCount={Math.max(0, members.length - 1)}
      member={{
        name: member.name,
        phone: member.phone,
        crewRole: member.crew_role,
        platformRole: member.platform_role,
      }}
      info={{
        birthDate6: member.birth_date6 ?? "",
        genderDigit: member.gender_digit ?? "",
        address: member.address ?? "",
        email: member.email ?? "",
      }}
      crew={{ id: crew.id, name: crew.name, color: crew.color, inviteCode: crew.invite_code }}
      team={team ? { name: team.name, color: team.color } : null}
      garmin={
        conn
          ? { connected: true, connectedAt: conn.connected_at, garminUserId: conn.garmin_user_id }
          : { connected: false, connectedAt: null, garminUserId: null }
      }
      season={
        season && rules
          ? {
              id: season.id,
              name: season.name,
              startDate: season.start_date,
              endDate: season.end_date,
              joined: Boolean(entry),
              phase: seasonPhase ?? "ended",
              startsAt: season.starts_at,
              endsAt: season.ends_at,
              rules: {
                allowedTypes: rules.allowedTypes,
                minDistanceKm: rules.minDistanceKm,
                dailyMaxKm: rules.dailyMaxKm,
                weekendBonusMultiplier: rules.weekendBonusMultiplier,
              },
            }
          : null
      }
      summary={{
        totalKm: myStat?.totalKm ?? 0,
        runCount: myStat?.runCount ?? 0,
        rank: myStat && myStat.totalKm > 0 ? myRank : null,
        memberCount: memberStats.length,
      }}
      records={(myLogsRes.data as CrewMileageLogRow[]) ?? []}
      banner={sp.garmin ? { status: sp.garmin, reason: sp.reason ?? "" } : null}
      profile={{
        bio: member.bio ?? "",
        pb5k: member.pb_5k ?? "",
        pb10k: member.pb_10k ?? "",
        pbHalf: member.pb_half ?? "",
        pbFull: member.pb_full ?? "",
      }}
      account={{
        username: member.username ?? "",
        hasPassword: Boolean(member.password_hash),
      }}
    />
  );
}
