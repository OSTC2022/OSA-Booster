import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { getSellerRowByMember, markBankTransferPaid, updateSellerOrderItem } from "@/lib/seller-server";

export const dynamic = "force-dynamic";

/**
 * 판매자 센터 — 주문·배송 관리 (내 상품이 포함된 주문만)
 *  · action=updateItem { itemId, fulfillmentStatus: preparing|shipped|delivered, carrier, trackingNo }
 *  · action=markPaid   { orderId } — 무통장입금 입금 확인
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("로그인이 필요합니다.", 401);
  const seller = await getSellerRowByMember(session.member.id);
  if (!seller) return jsonError("총관리자의 판매자 지정이 필요한 전용 공간이에요.", 403);
  if (seller.status !== "active") return jsonError("판매가 정지된 판매자 계정이에요. 크루원 운영자에게 문의해 주세요.", 403);

  const body = await readJsonBody(request);
  const action = str(body.action);

  if (action === "updateItem") {
    const itemId = str(body.itemId);
    if (!itemId) return jsonError("주문 상품을 찾을 수 없습니다.", 400);
    const result = await updateSellerOrderItem(seller.id, itemId, {
      fulfillmentStatus: body.fulfillmentStatus,
      carrier: body.carrier,
      trackingNo: body.trackingNo,
    });
    if (!result.ok) return jsonError(result.error, result.status);
    return jsonOk({ itemId, orderStatus: result.orderStatus });
  }

  if (action === "markPaid") {
    const orderId = str(body.orderId);
    if (!orderId) return jsonError("주문을 찾을 수 없습니다.", 400);
    const result = await markBankTransferPaid(seller.id, orderId);
    if (!result.ok) return jsonError(result.error, result.status);
    return jsonOk({ orderId, orderStatus: result.orderStatus, paymentStatus: result.paymentStatus });
  }

  return jsonError("알 수 없는 요청입니다.", 400);
}
