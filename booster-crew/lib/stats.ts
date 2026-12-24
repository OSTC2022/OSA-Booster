import { round2 } from "@/lib/rules";
import type {
  CrewMileageLogRow,
  CrewMemberRow,
  CrewRow,
  CrewSeasonEntryRow,
  CrewTeamRow,
} from "@/lib/types";

/**
 * 시즌/대항전 점수는 season_counted_km 만 사용한다.
 *  · 활성 시즌 참전 크루의 "설정된 룰"을 적용한 거리 — 없으면 NULL/0.
 *  · 개인 마일리지(credited_km = 실제 원거리)와 완전히 분리돼 있다.
 */
export function battleKm(log: { season_counted_km?: number | string | null }): number {
  const n = Number(log.season_counted_km ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export type CrewSeasonStats = {
  crew: CrewRow;
  entry: CrewSeasonEntryRow | null;
  totalKm: number;
  runCount: number;
  memberCount: number;
  activeMemberCount: number;
  avgPerMemberKm: number;
  targetKm: number | null;
  achievementPct: number | null;
};

export function buildCrewStats(input: {
  crews: CrewRow[];
  entries: CrewSeasonEntryRow[];
  members: Pick<CrewMemberRow, "id" | "crew_id">[];
  logs: Pick<CrewMileageLogRow, "crew_id" | "season_counted_km">[];
}): CrewSeasonStats[] {
  const totalByCrew = new Map<string, number>();
  const runsByCrew = new Map<string, number>();
  const runnersByCrew = new Map<string, Set<string>>();
  for (const log of input.logs) {
    totalByCrew.set(log.crew_id, (totalByCrew.get(log.crew_id) ?? 0) + battleKm(log));
    runsByCrew.set(log.crew_id, (runsByCrew.get(log.crew_id) ?? 0) + 1);
  }
  const membersByCrew = new Map<string, number>();
  for (const m of input.members) {
    membersByCrew.set(m.crew_id, (membersByCrew.get(m.crew_id) ?? 0) + 1);
  }
  const entryByCrew = new Map(input.entries.map((e) => [e.crew_id, e]));

  return input.crews.map((crew) => {
    const totalKm = round2(totalByCrew.get(crew.id) ?? 0);
    const memberCount = membersByCrew.get(crew.id) ?? 0;
    const entry = entryByCrew.get(crew.id) ?? null;
    const targetKm = entry ? Number(entry.team_target_km) : null;
    return {
      crew,
      entry,
      totalKm,
      runCount: runsByCrew.get(crew.id) ?? 0,
      memberCount,
      activeMemberCount: runnersByCrew.get(crew.id)?.size ?? 0,
      avgPerMemberKm: memberCount > 0 ? round2(totalKm / memberCount) : 0,
      targetKm,
      achievementPct: targetKm && targetKm > 0 ? round2((totalKm / targetKm) * 100) : null,
    };
  });
}

export type TeamStat = {
  team: CrewTeamRow;
  totalKm: number;
  memberCount: number;
  avgPerMemberKm: number;
  runCount: number;
};

export function buildTeamStats(input: {
  teams: CrewTeamRow[];
  members: Pick<CrewMemberRow, "id" | "team_id">[];
  logs: Pick<CrewMileageLogRow, "member_id" | "team_id" | "season_counted_km">[];
  teamIdByMember?: Map<string, string | null>;
}): TeamStat[] {
  const teamIdByMember = input.teamIdByMember ?? new Map(input.members.map((m) => [m.id, m.team_id]));
  const out = input.teams.map((team) => ({
    team,
    totalKm: 0,
    memberCount: input.members.filter((m) => m.team_id === team.id).length,
    avgPerMemberKm: 0,
    runCount: 0,
  }));
  const byId = new Map(out.map((s) => [s.team.id, s]));
  for (const log of input.logs) {
    const teamId = teamIdByMember.get(log.member_id) ?? log.team_id;
    if (!teamId) continue;
    const stat = byId.get(teamId);
    if (!stat) continue;
    stat.totalKm += battleKm(log);
    stat.runCount += 1;
  }
  for (const stat of out) {
    stat.totalKm = round2(stat.totalKm);
    stat.avgPerMemberKm = stat.memberCount > 0 ? round2(stat.totalKm / stat.memberCount) : 0;
  }
  return out.sort((a, b) => b.totalKm - a.totalKm || a.team.sort_order - b.team.sort_order);
}

export type MemberStat = {
  member: Pick<CrewMemberRow, "id" | "name" | "team_id" | "crew_id"> & { crew_role?: string };
  totalKm: number;
  runCount: number;
};

export function buildMemberStats(input: {
  members: (Pick<CrewMemberRow, "id" | "name" | "team_id" | "crew_id"> & { crew_role?: string })[];
  logs: Pick<CrewMileageLogRow, "member_id" | "season_counted_km">[];
}): MemberStat[] {
  const total = new Map<string, number>();
  const count = new Map<string, number>();
  for (const log of input.logs) {
    total.set(log.member_id, (total.get(log.member_id) ?? 0) + battleKm(log));
    count.set(log.member_id, (count.get(log.member_id) ?? 0) + 1);
  }
  return input.members
    .map((member) => ({
      member,
      totalKm: round2(total.get(member.id) ?? 0),
      runCount: count.get(member.id) ?? 0,
    }))
    .sort((a, b) => b.totalKm - a.totalKm || b.runCount - a.runCount || a.member.name.localeCompare(b.member.name));
}
