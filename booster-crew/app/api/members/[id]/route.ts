import { jsonError, jsonOk } from "@/lib/api";
import { getCurrentSeason } from "@/lib/data";
import { categoryLabel } from "@/lib/rules";
import { getDb } from "@/lib/supabase";
import { todayKstDateKey } from "@/lib/kst";
import type { CrewMemberRow, CrewMileageLogRow, CrewRow, CrewTeamRow } from "@/lib/types";

export const dynamic = "force-dynamic";

type ProfileMember = Pick<
  CrewMemberRow,
  | "id"
  | "crew_id"
  | "name"
  | "team_id"
  | "crew_role"
  | "platform_role"
  | "bio"
  | "pb_5k"
  | "pb_10k"
  | "pb_half"
  | "pb_full"
  | "created_at"
>;

function formatPace(totalSeconds: number, totalKm: number): string | null {
  if (!Number.isFinite(totalSeconds) || !Number.isFinite(totalKm) || totalKm <= 0) return null;
  const secPerKm = totalSeconds / totalKm;
  if (!Number.isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) return null;
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  const mm = s === 60 ? m + 1 : m;
  const ss = s === 60 ? 0 : s;
  return `${mm}'${String(ss).padStart(2, "0")}"`;
}

/** 공개 프로필 카드 — 소속 크루·팀·역할·가민 배지 + 러닝 기록 요약 (전화번호 등 비공개) */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const db = getDb();
  const { data: memberData } = await db
    .from("crew_members")
    .select("id, crew_id, name, team_id, crew_role, platform_role, bio, pb_5k, pb_10k, pb_half, pb_full, created_at")
    .eq("id", id)
    .maybeSingle();
  if (!memberData) return jsonError("크루원을 찾을 수 없습니다.", 404);
  const member = memberData as ProfileMember;

  const [crewRes, garminRes, logsRes, season] = await Promise.all([
    db.from("crews").select("id, name, color").eq("id", member.crew_id).maybeSingle(),
    db.from("crew_garmin_connections").select("connected_at").eq("member_id", member.id).maybeSingle(),
    db
      .from("crew_mileage_logs")
      .select("id, season_id, activity_date, distance_km, credited_km, duration_seconds, activity_type, source, rule_note, memo, created_at")
      .eq("member_id", member.id)
      .order("activity_date", { ascending: false })
      .order("created_at", { ascending: false }),
    getCurrentSeason(),
  ]);

  const crew = (crewRes.data as Pick<CrewRow, "id" | "name" | "color"> | null) ?? null;
  let team: Pick<CrewTeamRow, "name" | "color"> | null = null;
  if (member.team_id) {
    const { data: teamData } = await db
      .from("crew_teams")
      .select("name, color")
      .eq("id", member.team_id)
      .maybeSingle();
    team = (teamData as Pick<CrewTeamRow, "name" | "color"> | null) ?? null;
  }

  const logs = (logsRes.data as Pick<
    CrewMileageLogRow,
    | "id"
    | "season_id"
    | "activity_date"
    | "distance_km"
    | "credited_km"
    | "duration_seconds"
    | "activity_type"
    | "source"
    | "rule_note"
    | "memo"
    | "created_at"
  >[]) ?? [];

  const monthKey = todayKstDateKey().slice(0, 7);
  const round2 = (n: number) => Math.round(n * 100) / 100;
  let seasonKm = 0;
  let monthKm = 0;
  let totalKm = 0;
  let totalSeconds = 0;
  let paceKm = 0;

  for (const log of logs) {
    const credited = Number(log.credited_km ?? 0);
    const distance = Number(log.distance_km ?? 0);
    totalKm += credited;
    if (season && log.season_id === season.season.id) seasonKm += credited;
    if (String(log.activity_date).startsWith(monthKey)) monthKm += credited;
    if (log.duration_seconds && log.duration_seconds > 0 && distance > 0) {
      totalSeconds += Number(log.duration_seconds);
      paceKm += distance;
    }
  }

  const recentLogs = logs.slice(0, 10).map((l) => ({
    id: l.id,
    activityDate: l.activity_date,
    distanceKm: Number(l.distance_km ?? 0),
    creditedKm: Number(l.credited_km ?? 0),
    durationSeconds: l.duration_seconds,
    activityType: l.activity_type,
    activityLabel: categoryLabel(l.activity_type),
    source: l.source,
    ruleNote: l.rule_note,
    memo: l.memo,
  }));

  return jsonOk({
    profile: {
      id: member.id,
      name: member.name,
      crew: crew ? { id: crew.id, name: crew.name, color: crew.color } : null,
      team: team ? { name: team.name, color: team.color } : null,
      crewRole: member.crew_role,
      platformRole: member.platform_role,
      garminConnected: Boolean(garminRes.data),
      bio: member.bio ?? null,
      pbs: {
        pb5k: member.pb_5k ?? null,
        pb10k: member.pb_10k ?? null,
        pbHalf: member.pb_half ?? null,
        pbFull: member.pb_full ?? null,
      },
      stats: {
        seasonName: season?.season.name ?? null,
        seasonKm: round2(seasonKm),
        monthKm: round2(monthKm),
        totalKm: round2(totalKm),
        totalRuns: logs.length,
        avgPace: formatPace(totalSeconds, paceKm),
      },
      recentLogs,
    },
  });
}
