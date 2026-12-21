import type { CrewBadge, CrewDirectoryEntry } from "@/lib/crew-directory";

/** 크루 뱃지 톤(색상) 클래스 — 서버·클라이언트 컴포넌트 공용 (client 모듈에서 export하지 않는다) */
export const CREW_BADGE_TONES: Record<CrewBadge["tone"], string> = {
  blue: "border-blue-200 bg-blue-50 text-blue-700",
  sky: "border-sky-200 bg-sky-50 text-sky-700",
  amber: "border-amber-200 bg-amber-50 text-amber-700",
  emerald: "border-emerald-200 bg-emerald-50 text-emerald-700",
  violet: "border-violet-200 bg-violet-50 text-violet-700",
  rose: "border-rose-200 bg-rose-50 text-rose-700",
};

/** 이번 달 목표 달성(100% 게이지) 또는 누적 100/500/1,000km 마일스톤을 이룬 크루인지 */
export function crewAchievementGlow(entry: CrewDirectoryEntry): "blue" | "gold" | null {
  const goalAchieved = entry.monthlyTargetKm > 0 && entry.monthlyKm >= entry.monthlyTargetKm;
  const milestoneIds = new Set(entry.badges.map((b) => b.id));
  const milestoneAchieved =
    milestoneIds.has("km100") || milestoneIds.has("km500") || milestoneIds.has("km1000");
  if (!goalAchieved && !milestoneAchieved) return null;
  const gold =
    milestoneIds.has("km1000") || milestoneIds.has("km500") || (goalAchieved && entry.monthlyKm >= 500);
  return gold ? "gold" : "blue";
}
