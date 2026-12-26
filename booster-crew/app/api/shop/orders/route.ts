import { NextResponse } from "next/server";

import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createShopOrder, listOrdersForMember, lookupOrderByNoAndPhone } from "@/lib/shop-store-server";

export const dynamic = "force-dynamic";

/**
 * 크루원 스토어 주문
 *  · POST — 주문 생성 (무통장입금 즉시 접수 / 토스카드는 pending 주문 생성 후 결제창 → confirm)
 *      body: { items: [{productId, optionLabel, qty}], paymentMethod: 'bank_transfer'|'toss_card',
 *              buyerName, buyerPhone, buyerEmail, receiverName, receiverPhone, zipCode, address1, address2, deliveryMemo }
 *  · GET  — 로그인 회원: 본인 주문 목록 / 비회원: ?orderNo=CO-...&phone=010... 조회
 */
export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, "shop:order");
  if (limited) return limited;

  const body = await readJsonBody(request);
  const session = await getSession();

  const result = await createShopOrder({
    items: body.items,
    checkout: body,
    paymentMethod: body.paymentMethod,
    buyerMemberId: session?.member.id ?? null,
  });
  if (!result.ok) return jsonError(result.error, result.status);

  const response = NextResponse.json({ ok: true, order: result.order }, { status: 201 });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function GET(request: Request) {
  const session = await getSession();
  if (session) {
    const orders = await listOrdersForMember(session.member.id);
    return jsonOk({ orders, scope: "member" });
  }

  const url = new URL(request.url);
  const orderNo = str(url.searchParams.get("orderNo") ?? "").toUpperCase();
  const phone = str(url.searchParams.get("phone") ?? "");
  if (!orderNo || !phone) {
    return jsonError("주문번호와 연락처를 입력해 주세요.", 400);
  }
  const limited = await enforceRateLimit(request, "shop:order-lookup");
  if (limited) return limited;

  const order = await lookupOrderByNoAndPhone(orderNo, phone);
  if (!order) {
    return jsonError("주문번호와 연락처가 일치하는 주문을 찾을 수 없습니다.", 404);
  }
  return jsonOk({ orders: [order], scope: "guest" });
}
