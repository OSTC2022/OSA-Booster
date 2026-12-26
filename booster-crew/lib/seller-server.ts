import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  CARRIERS,
  deriveOrderStatus,
  FULFILLMENT_STATUS_LABEL,
  isValidTrackingNo,
  ORDER_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  paymentStatusLabel,
  validateStoreProductInput,
  type FulfillmentStatus,
  type PaymentMethod,
  type PaymentStatus,
  type OrderStatus,
  type SellerStatus,
  type StoreProductInput,
} from "@/lib/shop-store";
import { parseIngredientsText, parseProductNutrition, parseProductOptions, parseStoreImages } from "@/lib/shop-store";
import { parseOrderMeta, toStoreProductView, type StoreProductView } from "@/lib/shop-store-server";
import { getDb } from "@/lib/supabase";
import type { CrewSellerRow, CrewShopOrderItemRow, CrewShopOrderRow } from "@/lib/types";

/* ── 판매자 프로필 ────────────────────────────────────────────────────────── */

export type SellerProfile = {
  id: string;
  memberId: string;
  storeName: string;
  slug: string | null;
  bio: string | null;
  csContact: string | null;
  businessNo: string | null;
  bankName: string | null;
  bankAccount: string | null;
  bankHolder: string | null;
  status: SellerStatus;
  createdAt: string;
  updatedAt: string;
};

export function toSellerProfile(row: CrewSellerRow): SellerProfile {
  return {
    id: row.id,
    memberId: row.member_id,
    storeName: row.store_name,
    slug: row.slug,
    bio: row.bio,
    csContact: row.cs_contact,
    businessNo: row.business_no,
    bankName: row.bank_name,
    bankAccount: row.bank_account,
    bankHolder: row.bank_holder,
    status: row.status === "suspended" ? "suspended" : "active",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getSellerRowByMember(memberId: string): Promise<CrewSellerRow | null> {
  try {
    const db = getDb();
    const { data, error } = await db.from("crew_sellers").select("*").eq("member_id", memberId).maybeSingle();
    if (error) {
      // 060 마이그레이션 전(테이블 없음) 등은 조용히 null
      if ((error as { code?: string }).code !== "PGRST205") console.error("[seller-server] getSellerRowByMember", error.message);
      return null;
    }
    return (data as CrewSellerRow | null) ?? null;
  } catch {
    return null;
  }
}

/** 요청(렌더) 범위 캐시 — 헤더·스토어 페이지·판매자 페이지가 같은 요청 안에서 공유 */
export const getSellerByMember = cache(async (memberId: string): Promise<SellerProfile | null> => {
  if (!memberId) return null;
  const row = await getSellerRowByMember(memberId);
  return row ? toSellerProfile(row) : null;
});

/* ── 판매자 대시보드 ──────────────────────────────────────────────────────── */

export type SellerOrderItemView = {
  id: string;
  productId: string | null;
  title: string;
  optionLabel: string | null;
  unitPriceKrw: number;
  qty: number;
  lineTotalKrw: number;
  fulfillmentStatus: FulfillmentStatus;
  fulfillmentLabel: string;
  carrier: string | null;
  trackingNo: string | null;
  shippedAt: string | null;
};

export type SellerOrderView = {
  orderId: string;
  orderNo: string;
  createdAt: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string | null;
  receiverName: string;
  receiverPhone: string;
  zipCode: string | null;
  address1: string;
  address2: string | null;
  deliveryMemo: string | null;
  paymentMethod: PaymentMethod;
  paymentMethodLabel: string;
  paymentStatus: PaymentStatus;
  paymentStatusLabel: string;
  orderStatus: OrderStatus;
  orderStatusLabel: string;
  mySubtotalKrw: number;
  myShippingShareKrw: number;
  orderTotalKrw: number;
  items: SellerOrderItemView[];
};

export type SellerStats = {
  productCount: number;
  activeCount: number;
  soldoutCount: number;
  hiddenCount: number;
  /** 아직 손대지 않은 신규 주문 상품(품목) 수 — fulfillment_status = placed */
  newOrderCount: number;
  preparingCount: number;
  shippedCount: number;
  deliveredCount: number;
  orderCount: number;
  /** 결제 완료(입금 확인 포함) 주문의 내 상품 매출 합계 */
  revenueKrw: number;
  /** 무통장입금 입금 대기 중인 주문 수 */
  waitingDepositCount: number;
};

export type SellerOverview = {
  seller: SellerProfile;
  stats: SellerStats;
  products: StoreProductView[];
  orders: SellerOrderView[];
};

async function loadSellerOrders(db: SupabaseClient, sellerId: string): Promise<SellerOrderView[]> {
  const { data: itemData, error: itemError } = await db
    .from("crew_shop_order_items")
    .select("*")
    .eq("seller_id", sellerId)
    .order("created_at", { ascending: false })
    .limit(300);
  if (itemError) {
    console.error("[seller-server] loadSellerOrders items", itemError.message);
    return [];
  }
  const items = (itemData as CrewShopOrderItemRow[] | null) ?? [];
  if (items.length === 0) return [];
  const orderIds = [...new Set(items.map((i) => i.order_id))];
  const { data: orderData, error: orderError } = await db
    .from("crew_shop_orders")
    .select("*")
    .in("id", orderIds)
    .order("created_at", { ascending: false });
  if (orderError) {
    console.error("[seller-server] loadSellerOrders orders", orderError.message);
    return [];
  }
  const itemsByOrder = new Map<string, CrewShopOrderItemRow[]>();
  for (const it of items) {
    const list = itemsByOrder.get(it.order_id) ?? [];
    list.push(it);
    itemsByOrder.set(it.order_id, list);
  }
  return ((orderData as CrewShopOrderRow[] | null) ?? []).map((order) => {
    const myItems = itemsByOrder.get(order.id) ?? [];
    const mySubtotal = myItems.reduce((s, it) => s + Number(it.line_total_krw ?? 0), 0);
    return {
      orderId: order.id,
      orderNo: order.order_no,
      createdAt: order.created_at,
      buyerName: order.buyer_name,
      buyerPhone: order.buyer_phone,
      buyerEmail: order.buyer_email,
      receiverName: order.receiver_name,
      receiverPhone: order.receiver_phone,
      zipCode: order.zip_code,
      address1: order.address1,
      address2: order.address2,
      deliveryMemo: order.delivery_memo,
      paymentMethod: order.payment_method,
      paymentMethodLabel: PAYMENT_METHOD_LABEL[order.payment_method] ?? order.payment_method,
      paymentStatus: order.payment_status,
      paymentStatusLabel: paymentStatusLabel(order.payment_status, order.payment_method),
      orderStatus: order.order_status,
      orderStatusLabel: ORDER_STATUS_LABEL[order.order_status] ?? order.order_status,
      mySubtotalKrw: mySubtotal,
      myShippingShareKrw: myItems.length > 0 ? Math.max(0, Number(order.shipping_fee_krw ?? 0)) : 0,
      orderTotalKrw: Number(order.total_krw ?? 0),
      items: myItems.map((it) => ({
        id: it.id,
        productId: it.product_id,
        title: it.title_snapshot,
        optionLabel: it.option_label,
        unitPriceKrw: Number(it.unit_price_krw ?? 0),
        qty: Number(it.qty ?? 1),
        lineTotalKrw: Number(it.line_total_krw ?? 0),
        fulfillmentStatus: it.fulfillment_status,
        fulfillmentLabel: FULFILLMENT_STATUS_LABEL[it.fulfillment_status] ?? it.fulfillment_status,
        carrier: it.carrier,
        trackingNo: it.tracking_no,
        shippedAt: it.shipped_at,
      })),
    };
  });
}

export function buildSellerStats(products: StoreProductView[], orders: SellerOrderView[]): SellerStats {
  const stats: SellerStats = {
    productCount: products.length,
    activeCount: 0,
    soldoutCount: 0,
    hiddenCount: 0,
    newOrderCount: 0,
    preparingCount: 0,
    shippedCount: 0,
    deliveredCount: 0,
    orderCount: orders.length,
    revenueKrw: 0,
    waitingDepositCount: 0,
  };
  for (const p of products) {
    if (p.status === "active") stats.activeCount += 1;
    else if (p.status === "soldout") stats.soldoutCount += 1;
    else stats.hiddenCount += 1;
  }
  for (const o of orders) {
    if (o.orderStatus === "canceled") continue;
    if (o.paymentMethod === "bank_transfer" && (o.paymentStatus === "pending" || o.paymentStatus === "failed")) {
      stats.waitingDepositCount += 1;
    }
    for (const it of o.items) {
      if (it.fulfillmentStatus === "canceled") continue;
      if (it.fulfillmentStatus === "placed") stats.newOrderCount += 1;
      else if (it.fulfillmentStatus === "preparing") stats.preparingCount += 1;
      else if (it.fulfillmentStatus === "shipped") stats.shippedCount += 1;
      else if (it.fulfillmentStatus === "delivered") stats.deliveredCount += 1;
      if (o.paymentStatus === "paid") stats.revenueKrw += it.lineTotalKrw;
    }
  }
  return stats;
}

export async function loadSellerOverview(sellerId: string): Promise<SellerOverview | null> {
  const db = getDb();
  const [{ data: sellerData, error: sellerError }, productsRes, orders] = await Promise.all([
    db.from("crew_sellers").select("*").eq("id", sellerId).maybeSingle(),
    db
      .from("crew_shop_products")
      .select(
        "id, name, brand, category, summary, description, price_text, image_url, emoji, purchase_url, purchase_label, is_partner, is_featured, is_hidden, coupon_rate, coupon_condition, coupon_code, sort_order, created_at, updated_at, seller_id, price_krw, original_price_krw, stock_qty, options_json, nutrition_json, shipping_fee_krw, free_shipping_over_krw, detail_md, images_json, status, crew_sellers(id, store_name, slug, bio, cs_contact, status)",
      )
      .eq("seller_id", sellerId)
      .order("created_at", { ascending: false }),
    loadSellerOrders(db, sellerId),
  ]);
  if (sellerError || !sellerData) return null;
  const seller = toSellerProfile(sellerData as CrewSellerRow);
  const products = ((productsRes.data ?? []) as Parameters<typeof toStoreProductView>[0][]).map(toStoreProductView);
  const stats = buildSellerStats(products, orders);
  return { seller, stats, products, orders };
}

/* ── 상품 관리 (판매자) ───────────────────────────────────────────────────── */

export type SellerProductResult = { ok: true; id: string } | { ok: false; error: string; status: number };

function productRowFromInput(value: StoreProductInput) {
  const nowIso = new Date().toISOString();
  return {
    name: value.name,
    brand: value.brand || null,
    category: value.category,
    summary: value.summary || null,
    price_krw: value.priceKrw,
    original_price_krw: value.originalPriceKrw,
    stock_qty: value.stockQty,
    options_json: value.options,
    nutrition_json: value.nutrition,
    shipping_fee_krw: value.shippingFeeKrw,
    free_shipping_over_krw: value.freeShippingOverKrw,
    detail_md: value.detailMd || null,
    images_json: value.images,
    image_url: value.images[0] ?? null,
    emoji: value.emoji || null,
    updated_at: nowIso,
  };
}

/** 상품 등록·수정 — 본인(seller_id) 상품만 수정 가능(타 판매자 상품 403) */
export async function saveSellerProduct(
  sellerId: string,
  raw: Record<string, unknown>,
  productId?: string | null,
): Promise<SellerProductResult> {
  const validated = validateStoreProductInput(raw);
  if (!validated.ok) return { ok: false, error: validated.error, status: 400 };
  const value = validated.value;
  const db = getDb();
  const nowIso = new Date().toISOString();
  const base = productRowFromInput(value);

  if (productId) {
    const { data: existingData } = await db
      .from("crew_shop_products")
      .select("id, seller_id, status")
      .eq("id", productId)
      .maybeSingle();
    const existing = existingData as { id: string; seller_id: string | null; status: string } | null;
    if (!existing) return { ok: false, error: "수정할 상품을 찾을 수 없습니다.", status: 404 };
    if (existing.seller_id !== sellerId) {
      return { ok: false, error: "본인 상품만 수정할 수 있습니다.", status: 403 };
    }
    // 품절이었는데 재고가 다시 생겼으면 판매 중으로 자동 복귀
    let nextStatus = existing.status;
    if (existing.status === "soldout" && (value.stockQty === null || value.stockQty > 0)) nextStatus = "active";
    const { error } = await db
      .from("crew_shop_products")
      .update({ ...base, status: nextStatus, is_hidden: nextStatus === "hidden" })
      .eq("id", productId)
      .eq("seller_id", sellerId);
    if (error) return { ok: false, error: `상품을 저장하지 못했습니다: ${error.message}`, status: 500 };
    return { ok: true, id: productId };
  }

  const status = value.stockQty === 0 ? "soldout" : "active";
  const { data: inserted, error } = await db
    .from("crew_shop_products")
    .insert({
      ...base,
      seller_id: sellerId,
      status,
      is_hidden: false,
      is_partner: false,
      is_featured: false,
      sort_order: 100,
      description: null,
      price_text: null,
      created_at: nowIso,
    })
    .select("id")
    .single();
  if (error || !inserted) return { ok: false, error: error?.message ?? "상품을 등록하지 못했습니다.", status: 500 };
  return { ok: true, id: (inserted as { id: string }).id };
}

export async function setSellerProductStatus(
  sellerId: string,
  productId: string,
  statusRaw: unknown,
): Promise<{ ok: true; status: string } | { ok: false; error: string; status: number }> {
  const status = String(statusRaw ?? "");
  if (status !== "active" && status !== "soldout" && status !== "hidden") {
    return { ok: false, error: "상태 값이 올바르지 않습니다.", status: 400 };
  }
  const db = getDb();
  const { data: existingData } = await db
    .from("crew_shop_products")
    .select("id, seller_id, stock_qty, options_json")
    .eq("id", productId)
    .maybeSingle();
  const existing = existingData as { id: string; seller_id: string | null; stock_qty: number | null; options_json: unknown } | null;
  if (!existing) return { ok: false, error: "상품을 찾을 수 없습니다.", status: 404 };
  if (existing.seller_id !== sellerId) return { ok: false, error: "본인 상품만 수정할 수 있습니다.", status: 403 };

  if (status === "active") {
    const options = parseProductOptions(existing.options_json);
    const noStock =
      options.length > 0
        ? options.every((o) => o.stock !== null && o.stock <= 0)
        : existing.stock_qty !== null && Number(existing.stock_qty) <= 0;
    if (noStock) {
      return { ok: false, error: "재고가 0이라 판매 중으로 바꿀 수 없어요. 재고를 먼저 늘려 주세요.", status: 409 };
    }
  }
  const { error } = await db
    .from("crew_shop_products")
    .update({ status, is_hidden: status === "hidden", updated_at: new Date().toISOString() })
    .eq("id", productId)
    .eq("seller_id", sellerId);
  if (error) return { ok: false, error: `상태를 바꾸지 못했습니다: ${error.message}`, status: 500 };
  return { ok: true, status };
}

export async function deleteSellerProduct(
  sellerId: string,
  productId: string,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const db = getDb();
  const { data: existing } = await db.from("crew_shop_products").select("id, seller_id").eq("id", productId).maybeSingle();
  const row = existing as { id: string; seller_id: string | null } | null;
  if (!row) return { ok: false, error: "상품을 찾을 수 없습니다.", status: 404 };
  if (row.seller_id !== sellerId) return { ok: false, error: "본인 상품만 삭제할 수 있습니다.", status: 403 };
  const { error } = await db.from("crew_shop_products").delete().eq("id", productId).eq("seller_id", sellerId);
  if (error) return { ok: false, error: `상품을 삭제하지 못했습니다: ${error.message}`, status: 500 };
  return { ok: true };
}

/* ── 주문·배송 관리 (판매자) ──────────────────────────────────────────────── */

export type SellerOrderActionResult = { ok: true; orderStatus: OrderStatus; paymentStatus?: PaymentStatus } | { ok: false; error: string; status: number };

/** 내 상품의 배송 상태·택배사·운송장 저장 + 주문 상태 자동 갱신 */
export async function updateSellerOrderItem(
  sellerId: string,
  itemId: string,
  input: { fulfillmentStatus?: unknown; carrier?: unknown; trackingNo?: unknown },
): Promise<SellerOrderActionResult> {
  const db = getDb();
  const { data: itemData } = await db.from("crew_shop_order_items").select("*").eq("id", itemId).maybeSingle();
  const item = itemData as CrewShopOrderItemRow | null;
  if (!item) return { ok: false, error: "주문 상품을 찾을 수 없습니다.", status: 404 };
  if (item.seller_id !== sellerId) return { ok: false, error: "내 상품의 주문만 처리할 수 있습니다.", status: 403 };

  const nextStatus = String(input.fulfillmentStatus ?? item.fulfillment_status) as FulfillmentStatus;
  if (!["preparing", "shipped", "delivered"].includes(nextStatus)) {
    return { ok: false, error: "배송 상태는 준비 중 · 발송 완료 · 배송 완료 중에서 선택해 주세요.", status: 400 };
  }
  const carrier = input.carrier === undefined ? (item.carrier ?? "") : String(input.carrier ?? "").trim();
  const trackingNo = input.trackingNo === undefined ? (item.tracking_no ?? "") : String(input.trackingNo ?? "").trim();

  const carrierFinal = carrier ? carrier.slice(0, 30) : null;
  const trackingFinal = trackingNo ? trackingNo.slice(0, 30) : null;
  if (nextStatus === "shipped" || nextStatus === "delivered") {
    if (!carrierFinal) return { ok: false, error: "택배사를 선택해 주세요.", status: 400 };
    if (!trackingFinal || !isValidTrackingNo(trackingFinal)) {
      return { ok: false, error: "운송장 번호를 6~24자(숫자·영문·하이픈)로 입력해 주세요.", status: 400 };
    }
    if (!(CARRIERS as readonly string[]).includes(carrierFinal) && carrierFinal.length < 1) {
      return { ok: false, error: "택배사를 선택해 주세요.", status: 400 };
    }
  }

  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    fulfillment_status: nextStatus,
    carrier: carrierFinal,
    tracking_no: trackingFinal,
  };
  if ((nextStatus === "shipped" || nextStatus === "delivered") && !item.shipped_at) patch.shipped_at = nowIso;

  const { error: itemError } = await db.from("crew_shop_order_items").update(patch).eq("id", itemId).eq("seller_id", sellerId);
  if (itemError) return { ok: false, error: `저장하지 못했습니다: ${itemError.message}`, status: 500 };

  // 주문 전체 상태 재계산
  const { data: orderData } = await db.from("crew_shop_orders").select("*").eq("id", item.order_id).maybeSingle();
  const order = orderData as CrewShopOrderRow | null;
  if (!order) return { ok: false, error: "주문을 찾을 수 없습니다.", status: 404 };
  const { data: allItems } = await db.from("crew_shop_order_items").select("fulfillment_status").eq("order_id", order.id);
  const statuses = ((allItems as { fulfillment_status: FulfillmentStatus }[] | null) ?? []).map((i) => i.fulfillment_status);
  const orderStatus = deriveOrderStatus(statuses, order.payment_status);
  const { error: orderError } = await db
    .from("crew_shop_orders")
    .update({ order_status: orderStatus, updated_at: nowIso })
    .eq("id", order.id);
  if (orderError) return { ok: false, error: `주문 상태를 갱신하지 못했습니다: ${orderError.message}`, status: 500 };
  return { ok: true, orderStatus };
}

/** 무통장입금 입금 확인 — 판매자(내 상품이 포함된 주문)만 */
export async function markBankTransferPaid(sellerId: string, orderId: string): Promise<SellerOrderActionResult> {
  const db = getDb();
  const { data: orderData } = await db.from("crew_shop_orders").select("*").eq("id", orderId).maybeSingle();
  const order = orderData as CrewShopOrderRow | null;
  if (!order) return { ok: false, error: "주문을 찾을 수 없습니다.", status: 404 };
  const { data: mine } = await db
    .from("crew_shop_order_items")
    .select("id")
    .eq("order_id", orderId)
    .eq("seller_id", sellerId)
    .limit(1);
  if (!mine || (mine as unknown[]).length === 0) {
    return { ok: false, error: "내 상품이 포함된 주문만 처리할 수 있습니다.", status: 403 };
  }
  if (order.payment_method !== "bank_transfer") {
    return { ok: false, error: "무통장입금 주문만 입금 확인할 수 있습니다.", status: 400 };
  }
  if (order.payment_status === "paid") return { ok: true, orderStatus: order.order_status, paymentStatus: "paid" };
  if (order.payment_status === "canceled" || order.payment_status === "refunded") {
    return { ok: false, error: "취소·환불된 주문은 입금 확인할 수 없습니다.", status: 409 };
  }
  const { data: allItems } = await db.from("crew_shop_order_items").select("fulfillment_status").eq("order_id", orderId);
  const statuses = ((allItems as { fulfillment_status: FulfillmentStatus }[] | null) ?? []).map((i) => i.fulfillment_status);
  const orderStatus = deriveOrderStatus(statuses, "paid");
  const nowIso = new Date().toISOString();
  const meta = { ...parseOrderMeta(order.payment_meta_json), bankPaidAt: nowIso, bankPaidBySellerId: sellerId };
  const { error } = await db
    .from("crew_shop_orders")
    .update({ payment_status: "paid", order_status: orderStatus, payment_meta_json: meta, updated_at: nowIso })
    .eq("id", orderId);
  if (error) return { ok: false, error: `입금 확인을 저장하지 못했습니다: ${error.message}`, status: 500 };
  return { ok: true, orderStatus, paymentStatus: "paid" };
}

/* ── 총관리자 판매자 관리 ─────────────────────────────────────────────────── */

export type AdminSellerView = SellerProfile & {
  memberName: string;
  memberEmail: string | null;
  memberPhone: string | null;
};

type SellerWithMember = CrewSellerRow & {
  crew_members?: { name?: string; email?: string | null; phone?: string | null } | { name?: string; email?: string | null; phone?: string | null }[] | null;
};

export async function loadAdminSellers(db?: SupabaseClient): Promise<AdminSellerView[]> {
  try {
    const client = db ?? getDb();
    const { data, error } = await client
      .from("crew_sellers")
      .select("*, crew_members(name, email, phone)")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("[seller-server] loadAdminSellers", error.message);
      return [];
    }
    return ((data ?? []) as SellerWithMember[]).map((row) => {
      const m = Array.isArray(row.crew_members) ? row.crew_members[0] : row.crew_members;
      const p = toSellerProfile(row);
      return {
        ...p,
        memberName: m?.name ?? "-",
        memberEmail: m?.email ?? null,
        memberPhone: m?.phone ?? null,
      };
    });
  } catch (error) {
    console.error("[seller-server] loadAdminSellers", error instanceof Error ? error.message : error);
    return [];
  }
}

function makeSlug(storeName: string, memberId: string): string {
  const base = storeName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  const suffix = memberId.replace(/[^a-z0-9]/gi, "").slice(0, 6).toLowerCase() || Math.random().toString(36).slice(2, 8);
  return `${base || "seller"}-${suffix}`;
}

export type AdminSellerActionOk = { ok: true; seller: SellerProfile };
export type AdminSellerActionErr = { ok: false; error: string; status: number };

/** 회원을 판매자로 지정 (이미 판매자면 상점명만 갱신 + 정지 해제) */
export async function assignSeller(
  memberId: string,
  input: { storeName?: unknown; csContact?: unknown; bio?: unknown },
): Promise<AdminSellerActionOk | AdminSellerActionErr> {
  const db = getDb();
  const { data: memberData } = await db.from("crew_members").select("id, name").eq("id", memberId).maybeSingle();
  const member = memberData as { id: string; name: string } | null;
  if (!member) return { ok: false, error: "회원을 찾을 수 없습니다.", status: 404 };
  const storeNameInput = String(input.storeName ?? "").trim().slice(0, 40);
  const nowIso = new Date().toISOString();

  const { data: existingData } = await db.from("crew_sellers").select("*").eq("member_id", memberId).maybeSingle();
  const existing = existingData as CrewSellerRow | null;
  if (existing) {
    const patch: Record<string, unknown> = { status: "active", updated_at: nowIso };
    if (storeNameInput) patch.store_name = storeNameInput;
    if (input.csContact !== undefined) patch.cs_contact = String(input.csContact ?? "").trim().slice(0, 120) || null;
    if (input.bio !== undefined) patch.bio = String(input.bio ?? "").trim().slice(0, 300) || null;
    const { data, error } = await db.from("crew_sellers").update(patch).eq("id", existing.id).select("*").single();
    if (error || !data) return { ok: false, error: error?.message ?? "판매자 정보를 저장하지 못했습니다.", status: 500 };
    return { ok: true, seller: toSellerProfile(data as CrewSellerRow) };
  }

  const storeName = storeNameInput || `${member.name} 스토어`;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const slug = attempt === 0 ? makeSlug(storeName, memberId) : `${makeSlug(storeName, memberId)}-${Math.floor(Math.random() * 900 + 100)}`;
    const { data, error } = await db
      .from("crew_sellers")
      .insert({
        member_id: memberId,
        store_name: storeName,
        slug,
        bio: String(input.bio ?? "").trim().slice(0, 300) || null,
        cs_contact: String(input.csContact ?? "").trim().slice(0, 120) || null,
        status: "active",
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select("*")
      .single();
    if (!error && data) return { ok: true, seller: toSellerProfile(data as CrewSellerRow) };
    const code = (error as { code?: string } | null)?.code;
    if (code === "23505") continue;
    return { ok: false, error: error?.message ?? "판매자 지정에 실패했습니다.", status: 500 };
  }
  return { ok: false, error: "판매자 지정에 실패했습니다. 잠시 후 다시 시도해 주세요.", status: 500 };
}

/** 판매자 상점명·상태·소개·CS·계좌 편집 */
export async function updateSeller(sellerId: string, input: Record<string, unknown>): Promise<AdminSellerActionOk | AdminSellerActionErr> {
  const db = getDb();
  const { data: existingData } = await db.from("crew_sellers").select("*").eq("id", sellerId).maybeSingle();
  const existing = existingData as CrewSellerRow | null;
  if (!existing) return { ok: false, error: "판매자를 찾을 수 없습니다.", status: 404 };

  const patch: Record<string, unknown> = {};
  if (input.storeName !== undefined) {
    const storeName = String(input.storeName ?? "").trim().slice(0, 40);
    if (!storeName) return { ok: false, error: "상점명을 입력해 주세요.", status: 400 };
    patch.store_name = storeName;
  }
  if (input.status !== undefined) {
    const status = String(input.status ?? "");
    if (status !== "active" && status !== "suspended") return { ok: false, error: "판매 상태 값이 올바르지 않습니다.", status: 400 };
    patch.status = status;
  }
  if (input.bio !== undefined) patch.bio = String(input.bio ?? "").trim().slice(0, 300) || null;
  if (input.csContact !== undefined) patch.cs_contact = String(input.csContact ?? "").trim().slice(0, 120) || null;
  if (input.businessNo !== undefined) patch.business_no = String(input.businessNo ?? "").trim().slice(0, 30) || null;
  if (input.bankName !== undefined) patch.bank_name = String(input.bankName ?? "").trim().slice(0, 30) || null;
  if (input.bankAccount !== undefined) patch.bank_account = String(input.bankAccount ?? "").trim().slice(0, 60) || null;
  if (input.bankHolder !== undefined) patch.bank_holder = String(input.bankHolder ?? "").trim().slice(0, 30) || null;
  if (Object.keys(patch).length === 0) return { ok: true, seller: toSellerProfile(existing) };
  patch.updated_at = new Date().toISOString();
  const { data, error } = await db.from("crew_sellers").update(patch).eq("id", sellerId).select("*").single();
  if (error || !data) return { ok: false, error: error?.message ?? "판매자 정보를 저장하지 못했습니다.", status: 500 };
  return { ok: true, seller: toSellerProfile(data as CrewSellerRow) };
}

/** 판매자 해제 — 상품을 전부 숨김 처리한 뒤 판매자 행 삭제(주문 이력은 스냅샷으로 보존) */
export async function removeSeller(sellerId: string): Promise<{ ok: true } | AdminSellerActionErr> {
  const db = getDb();
  const { data: existing } = await db.from("crew_sellers").select("id").eq("id", sellerId).maybeSingle();
  if (!existing) return { ok: false, error: "판매자를 찾을 수 없습니다.", status: 404 };
  const nowIso = new Date().toISOString();
  const { error: hideError } = await db
    .from("crew_shop_products")
    .update({ status: "hidden", is_hidden: true, updated_at: nowIso })
    .eq("seller_id", sellerId);
  if (hideError) return { ok: false, error: `상품을 정리하지 못했습니다: ${hideError.message}`, status: 500 };
  const { error } = await db.from("crew_sellers").delete().eq("id", sellerId);
  if (error) return { ok: false, error: `판매자를 해제하지 못했습니다: ${error.message}`, status: 500 };
  return { ok: true };
}

/** 판매자 상품 입력을 폼 상태(문자열)로 변환 — 판매자 센터 수정 폼 채우기용 */
export function productViewToFormValue(p: StoreProductView) {
  return {
    name: p.name,
    brand: p.brand ?? "",
    category: p.category,
    summary: p.summary ?? "",
    priceKrw: p.priceKrw === null ? "" : String(p.priceKrw),
    originalPriceKrw: p.originalPriceKrw === null ? "" : String(p.originalPriceKrw),
    stockQty: p.stockQty === null ? "" : String(p.stockQty),
    options: p.options.map((o) => ({
      label: o.label,
      priceDelta: o.priceDelta === 0 ? "" : String(o.priceDelta),
      stock: o.stock === null ? "" : String(o.stock),
    })),
    nutrition: {
      servingSize: p.nutrition?.servingSize ?? "",
      timing: p.nutrition?.timing ?? "",
      ingredients: (p.nutrition?.ingredients ?? []).map((i) => (i.amount ? `${i.name}, ${i.amount}` : i.name)).join("\n"),
      notes: p.nutrition?.notes ?? "",
    },
    shippingFeeKrw: String(p.shippingFeeKrw),
    freeShippingOverKrw: String(p.freeShippingOverKrw),
    detailMd: p.detailMd ?? "",
    images: p.images,
    emoji: p.emoji ?? "",
  };
}

// 재노출 — 서버 모듈에서 함께 쓰는 파서
export { parseIngredientsText, parseProductOptions, parseProductNutrition, parseStoreImages };
