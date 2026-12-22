import { jsonError, jsonOk } from "@/lib/api";
import { loadCrewBadges } from "@/lib/crew-badges-server";
import { loadRoomHeroExtras } from "@/lib/room-hero";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * 광장 크루 상세 모달(MY CREW 카드)용 — 크루 뱃지 31종 + 하단 3칸 지표(지역 순위 · 이달 출석 · 크루 뱃지 합계)
 *  · 공개 정보(크루 뱃지·순위)만 반환한다.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  const { data } = await db.from("crews").select("*").eq("id", id).maybeSingle();
  if (!data) return jsonError("크루를 찾을 수 없습니다.", 404);
  const crew = data as CrewRow;
  const [{ badges, stats }, hero] = await Promise.all([
    loadCrewBadges(db, crew),
    loadRoomHeroExtras(crew),
  ]);
  return jsonOk({
    badges,
    stats,
    hero: {
      regionRank: hero.regionRank,
      regionCrewCount: hero.regionCrewCount,
      nationalRank: hero.nationalRank,
      nationalCrewCount: hero.nationalCrewCount,
      monthlyAttendanceCount: hero.monthlyAttendanceCount,
      memberBadgeTotal: hero.memberBadgeTotal,
    },
  });
}
