import { jsonError, jsonOk } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { getSellerRowByMember, loadSellerOverview, toSellerProfile } from "@/lib/seller-server";

export const dynamic = "force-dynamic";

/** 판매자 센터 대시보드 데이터 — 내 상품 · 주문 · 통계 (판매자 지정 회원 전용) */
export async function GET() {
  const session = await getSession();
  if (!session) return jsonError("로그인이 필요합니다.", 401);
  const sellerRow = await getSellerRowByMember(session.member.id);
  if (!sellerRow) return jsonError("총관리자의 판매자 지정이 필요한 전용 공간이에요.", 403);
  if (sellerRow.status !== "active") {
    return jsonError("판매가 정지된 판매자 계정이에요. 크루원 운영자에게 문의해 주세요.", 403);
  }
  const overview = await loadSellerOverview(sellerRow.id);
  if (!overview) return jsonError("판매자 정보를 불러오지 못했습니다.", 500);
  return jsonOk({
    seller: toSellerProfile(sellerRow),
    stats: overview.stats,
    products: overview.products,
    orders: overview.orders,
  });
}
