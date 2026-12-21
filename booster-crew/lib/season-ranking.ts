import type { CrewSeasonStats } from "@/lib/stats";

export type PodiumEntry = {
  stat: CrewSeasonStats;
  rank: number;
};

/** 참전 크루를 총 누적 거리(동률 시 1인 평균) 순으로 정렬해 등수 매김 */
export function rankCrewStats(stats: CrewSeasonStats[]): PodiumEntry[] {
  return [...stats]
    .filter((s) => s.entry !== null)
    .sort(
      (a, b) =>
        b.totalKm - a.totalKm ||
        b.avgPerMemberKm - a.avgPerMemberKm ||
        b.activeMemberCount - a.activeMemberCount ||
        a.crew.name.localeCompare(b.crew.name),
    )
    .map((stat, i) => ({ stat, rank: i + 1 }));
}
