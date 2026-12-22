import { jsonError, jsonOk, requireSession } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { getBattleAdjustments } from "@/lib/battle-adjustments";
import { loadSeasonBattleSnapshot } from "@/lib/battle-data";
import { loadOfficialRecords } from "@/lib/official-records-data";
import { getBetaInstantCrewApproval } from "@/lib/platform-settings";
import { getShopCouponRules, getShopProducts } from "@/lib/shop-data";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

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

  // 승인된 크루(대강전 스탯 포함) + 승인 대기 신청 크루까지 모두 목록에 올린다 (크루 삭제/신청 취소 포함)
  const db = getDb();
  const { data: allCrewsData } = await db
    .from("crews")
    .select("id, name, color, approval_status, created_at")
    .order("created_at", { ascending: true });
  const allCrews =
    (allCrewsData as Pick<CrewRow, "id" | "name" | "color" | "approval_status" | "created_at">[]) ?? [];
  const statByCrew = new Map(snapshot.allStats.map((s) => [s.crew.id, s]));

  const crews = allCrews
    .map((c) => {
      const stat = statByCrew.get(c.id);
      const adj = adjustments.get(c.id);
      return {
        id: c.id,
        name: c.name,
        color: c.color,
        approvalStatus: c.approval_status ?? "approved",
        pending: (c.approval_status ?? "approved") !== "approved",
        joined: stat ? stat.entry !== null : false,
        totalKm: stat?.totalKm ?? 0,
        avgPerMemberKm: stat?.avgPerMemberKm ?? 0,
        memberCount: stat?.memberCount ?? 0,
        baseRank: baseRankByCrew.get(c.id) ?? null,
        hidden: Boolean(adj?.hidden),
        rankOverride: adj?.rank_override ?? null,
        note: adj?.note ?? null,
      };
    })
    .sort((a, b) => {
      const ra = a.baseRank ?? 9999;
      const rb = b.baseRank ?? 9999;
      return ra - rb || Number(a.pending) - Number(b.pending) || a.name.localeCompare(b.name);
    });

  const [records, products, couponRules, betaInstantCrewApproval, inquiriesRes] = await Promise.all([
    loadOfficialRecords({ includeDeleted: true, limit: 80 }),
    getShopProducts(true),
    getShopCouponRules(),
    getBetaInstantCrewApproval(),
    db
      .from("crew_partner_inquiries")
      .select("id, company_name, contact_name, contact_info, inquiry_type, message, status, created_at")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  const inquiries = ((inquiriesRes.data ?? []) as {
    id: string;
    company_name: string;
    contact_name: string;
    contact_info: string;
    inquiry_type: string;
    message: string;
    status: string;
    created_at: string;
  }[]).map((row) => ({
    id: row.id,
    companyName: row.company_name,
    contactName: row.contact_name,
    contactInfo: row.contact_info,
    inquiryType: row.inquiry_type,
    message: row.message,
    status: row.status,
    createdAt: row.created_at,
  }));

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
    betaInstantCrewApproval,
    inquiries,
  });
}
