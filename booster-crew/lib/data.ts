import { todayKstDateKey } from "@/lib/kst";
import { getDb } from "@/lib/supabase";
import type {
  CrewMileageLogRow,
  CrewMemberRow,
  CrewSeasonEntryRow,
  CrewSeasonRow,
  CrewSubscriptionEventRow,
  CrewTeamRow,
} from "@/lib/types";

export type CurrentSeason = {
  season: CrewSeasonRow;
  entries: CrewSeasonEntryRow[];
};

/** 오늘(KST) 기준 진행 중인 활성 시즌, 없으면 가장 최근 활성 시즌 */
export async function getCurrentSeason(): Promise<CurrentSeason | null> {
  const db = getDb();
  const today = todayKstDateKey();
  const { data: seasons, error } = await db
    .from("crew_seasons")
    .select("*")
    .eq("is_active", true)
    .order("start_date", { ascending: false });
  if (error || !seasons?.length) return null;
  const rows = seasons as CrewSeasonRow[];
  const covering = rows.find((s) => s.start_date <= today && today <= s.end_date);
  const season = covering ?? rows[0];
  const { data: entries } = await db
    .from("crew_season_entries")
    .select("*")
    .eq("season_id", season.id);
  return { season, entries: (entries as CrewSeasonEntryRow[]) ?? [] };
}

export async function findActiveSeasonForDate(dateKey: string): Promise<CrewSeasonRow | null> {
  const db = getDb();
  const { data } = await db
    .from("crew_seasons")
    .select("*")
    .eq("is_active", true)
    .lte("start_date", dateKey)
    .gte("end_date", dateKey)
    .order("start_date", { ascending: false })
    .limit(1);
  const rows = (data as CrewSeasonRow[]) ?? [];
  return rows[0] ?? null;
}

export async function getSeasonEntry(
  seasonId: string,
  crewId: string,
): Promise<CrewSeasonEntryRow | null> {
  const db = getDb();
  const { data } = await db
    .from("crew_season_entries")
    .select("*")
    .eq("season_id", seasonId)
    .eq("crew_id", crewId)
    .maybeSingle();
  return (data as CrewSeasonEntryRow | null) ?? null;
}

export async function getSeasonById(id: string): Promise<CrewSeasonRow | null> {
  const db = getDb();
  const { data } = await db.from("crew_seasons").select("*").eq("id", id).maybeSingle();
  return (data as CrewSeasonRow | null) ?? null;
}

export async function getSeasonLogs(
  season: CrewSeasonRow,
  crewId?: string,
): Promise<CrewMileageLogRow[]> {
  const db = getDb();
  let query = db
    .from("crew_mileage_logs")
    .select("*")
    .eq("season_id", season.id)
    .order("activity_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (crewId) query = query.eq("crew_id", crewId);
  const { data, error } = await query;
  if (error) {
    console.error("[data] getSeasonLogs", error.message);
    return [];
  }
  return (data as CrewMileageLogRow[]) ?? [];
}

export async function getTeamsByCrew(crewId: string): Promise<CrewTeamRow[]> {
  const db = getDb();
  const { data } = await db
    .from("crew_teams")
    .select("*")
    .eq("crew_id", crewId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  return (data as CrewTeamRow[]) ?? [];
}

export async function getMembersByCrew(crewId: string): Promise<CrewMemberRow[]> {
  const db = getDb();
  const { data } = await db
    .from("crew_members")
    .select("*")
    .eq("crew_id", crewId)
    .order("created_at", { ascending: true });
  return (data as CrewMemberRow[]) ?? [];
}

export async function getSubscriptionEvents(crewId: string): Promise<CrewSubscriptionEventRow[]> {
  const db = getDb();
  const { data } = await db
    .from("crew_subscription_events")
    .select("*")
    .eq("crew_id", crewId)
    .order("created_at", { ascending: false })
    .limit(12);
  return (data as CrewSubscriptionEventRow[]) ?? [];
}
