import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { confirmTossPayment, getTossPaymentsConfig, summarizeTossPayment } from "@/lib/toss-payments-server";
import { parseOrderMeta } from "@/lib/shop-store-server";
import { getDb } from "@/lib/supabase";
import type { CrewShopOrderRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * 토스페이먼츠 v2 결제 승인 — 토스 결제창 성공 리다이렉트(paymentKey · orderId · amount) 후 호출
 *  · body: { paymentKey, orderId(=order_no), amount }
 *  · 서버에서 주문(주문번호·결제수단·금액·상태)을 검증한 뒤 토스 승인 API 호출 → 성공 시 paid 반영
 *  · TOSS_SECRET_KEY 미설정 시 503 (PG 연동 준비 중) — 가짜 승인 없음
 */
export async function POST(request: Request) {
  const config = getTossPaymentsConfig();
  if (!config.enabled) {
    return jsonError("PG 연동 준비 중이에요 — 토스페이먼츠 키가 등록되면 즉시 개통됩니다.", 503);
  }
  const body = await readJsonBody(request);
  const paymentKey = str(body.paymentKey);
  const orderNo = str(body.orderId).toUpperCase();
  const amountNum = Number(body.amount);
  if (!paymentKey || !orderNo) return jsonError("결제 승인 정보가 올바르지 않습니다.", 400);
  if (!Number.isFinite(amountNum) || amountNum < 0) return jsonError("결제 금액이 올바르지 않습니다.", 400);
  const amount = Math.round(amountNum);

  const db = getDb();
  const { data: orderData, error: orderError } = await db
    .from("crew_shop_orders")
    .select("*")
    .eq("order_no", orderNo)
    .maybeSingle();
  if (orderError) return jsonError("주문 정보를 불러오지 못했습니다.", 500);
  const order = orderData as CrewShopOrderRow | null;
  if (!order) return jsonError("주문을 찾을 수 없습니다.", 404);
  if (order.payment_method !== "toss_card") return jsonError("카드 결제 주문이 아닙니다.", 400);
  if (order.payment_status === "paid") {
    // 이미 승인된 주문 — 재승인하지 않고 그대로 성공 응답
    return jsonOk({ orderNo: order.order_no, paymentStatus: "paid", alreadyPaid: true });
  }
  if (order.payment_status === "canceled" || order.payment_status === "refunded") {
    return jsonError("취소·환불된 주문은 결제 승인할 수 없습니다.", 409);
  }
  if (Number(order.total_krw) !== amount) {
    return jsonError("결제 금액이 주문 금액과 일치하지 않습니다.", 400);
  }

  const result = await confirmTossPayment({ paymentKey, orderId: orderNo, amount });
  if (!result.ok) {
    await db
      .from("crew_shop_orders")
      .update({ payment_status: "failed", updated_at: new Date().toISOString() })
      .eq("id", order.id)
      .eq("payment_status", "pending");
    return jsonError(result.error, result.status, result.code ? { code: result.code } : {});
  }

  const nowIso = new Date().toISOString();
  const meta = {
    ...parseOrderMeta(order.payment_meta_json),
    toss: summarizeTossPayment(result.payment),
  };
  const { error: updateError } = await db
    .from("crew_shop_orders")
    .update({
      payment_status: "paid",
      order_status: order.order_status === "placed" ? "paid" : order.order_status,
      payment_key: paymentKey,
      payment_meta_json: meta,
      updated_at: nowIso,
    })
    .eq("id", order.id);
  if (updateError) {
    console.error("[toss/confirm] update order", updateError.message);
    return jsonError("결제는 승인되었지만 주문 상태를 저장하지 못했습니다. 고객센터로 문의해 주세요.", 500);
  }
  return jsonOk({ orderNo: order.order_no, paymentStatus: "paid", amount });
}
