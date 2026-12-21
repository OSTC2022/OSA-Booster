import { jsonError, jsonOk, requireSession } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { getBattleAdjustments } from "@/lib/battle-adjustments";
import { loadSeasonBattleSnapshot } from "@/lib/battle-data";
import { loadOfficialRecords } from "@/lib/official-records-data";
import { getShopCouponRules, getShopProducts } from "@/lib/shop-data";

export const dynamic = "force-dynamic";

/** 운영자 사이드바 데이터 — 대항전 크루/조정, 경품 배너, 공식기록, 상품, 쿠폰 규칙 (플랫폼 관리자 전용) */
export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 볼 수 있습니다.", 403);
  }

  const snapshot = await loadSeasonBattleSnapshot();
  const season = snapshot.season;
  const adjustments = season ? await getBattleAdjustments(season.id) : new Map();

  const baseRankByCrew = new Map<string, number>();
  snapshot.participating.forEach((stat, i) => baseRankByCrew.set(stat.crew.id, i + 1));

  const crews = [...snapshot.allStats]
    .sort((a, b) => {
      const ra = baseRankByCrew.get(a.crew.id) ?? 9999;
      const rb = baseRankByCrew.get(b.crew.id) ?? 9999;
      return ra - rb || b.totalKm - a.totalKm || a.crew.name.localeCompare(b.crew.name);
    })
    .map((stat) => {
      const adj = adjustments.get(stat.crew.id);
      return {
        id: stat.crew.id,
        name: stat.crew.name,
        color: stat.crew.color,
        joined: stat.entry !== null,
        totalKm: stat.totalKm,
        avgPerMemberKm: stat.avgPerMemberKm,
        memberCount: stat.memberCount,
        baseRank: baseRankByCrew.get(stat.crew.id) ?? null,
        hidden: Boolean(adj?.hidden),
        rankOverride: adj?.rank_override ?? null,
        note: adj?.note ?? null,
      };
    });

  const [records, products, couponRules] = await Promise.all([
    loadOfficialRecords({ includeDeleted: true, limit: 80 }),
    getShopProducts(true),
    getShopCouponRules(),
  ]);

  return jsonOk({
    season: season
      ? {
          id: season.id,
          name: season.name,
          phase: snapshot.phase,
          prize: {
            badge: season.prize_badge ?? "",
            title: season.prize_title ?? "",
            body: season.prize_body ?? "",
          },
        }
      : null,
    crews,
    records,
    products,
    couponRules,
  });
}
