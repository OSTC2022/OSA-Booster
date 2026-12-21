import { getCurrentSeason, getSeasonLogs } from "@/lib/data";
import type { SeasonPhase } from "@/lib/season";
import { buildCrewStats, type CrewSeasonStats } from "@/lib/stats";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow, CrewRow, CrewSeasonRow } from "@/lib/types";

export type SeasonBattleSnapshot = {
  season: CrewSeasonRow | null;
  phase: SeasonPhase | null;
  /** 참전 신청한 크루만(totalKm 내림차순) — 대항전 순위 계산의 기본 순서 */
  participating: CrewSeasonStats[];
  /** 승인된 전체 크루의 스탯(미참전 포함) */
  allStats: CrewSeasonStats[];
};

/** 현재(진행 중 → 예정 → 최근 종료) 시즌의 크루 대항전 스냅샷 */
export async function loadSeasonBattleSnapshot(): Promise<SeasonBattleSnapshot> {
  const current = await getCurrentSeason();
  const season = current?.season ?? null;
  const phase = current?.phase ?? null;
  const entries = current?.entries ?? [];
  if (!season) return { season: null, phase: null, participating: [], allStats: [] };

  const db = getDb();
  const [{ data: crewsData }, { data: membersData }, logs] = await Promise.all([
    db.from("crews").select("*").order("created_at", { ascending: true }),
    db
      .from("crew_members")
      .select("id, crew_id, name, team_id")
      .eq("join_status", "approved")
      .order("created_at", { ascending: true }),
    getSeasonLogs(season),
  ]);
  const crews = ((crewsData as CrewRow[]) ?? []).filter((c) => (c.approval_status ?? "approved") === "approved");
  const members = (membersData as Pick<CrewMemberRow, "id" | "crew_id" | "name" | "team_id">[]) ?? [];
  const allStats = buildCrewStats({ crews, entries, members, logs });
  const participating = allStats
    .filter((s) => s.entry !== null)
    .sort((a, b) => b.totalKm - a.totalKm || b.avgPerMemberKm - a.avgPerMemberKm || a.crew.name.localeCompare(b.crew.name));
  return { season, phase, participating, allStats };
}
