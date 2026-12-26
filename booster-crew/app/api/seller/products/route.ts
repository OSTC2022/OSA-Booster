import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { deleteSellerProduct, getSellerRowByMember, saveSellerProduct, setSellerProductStatus } from "@/lib/seller-server";

export const dynamic = "force-dynamic";

/**
 * 판매자 센터 — 상품 등록·수정·상태 변경·삭제 (active 판매자 본인 상품만)
 *  · action=save      { id?, name, brand, category, summary, priceKrw, originalPriceKrw, stockQty,
 *                       options:[{label,priceDelta,stock}], nutrition:{servingSize,timing,ingredients:[{name,amount}],notes},
 *                       shippingFeeKrw, freeShippingOverKrw, detailMd, images:[url], emoji }
 *  · action=setStatus { id, status: active|soldout|hidden }
 *  · action=delete    { id }
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonError("로그인이 필요합니다.", 401);
  const seller = await getSellerRowByMember(session.member.id);
  if (!seller) return jsonError("총관리자의 판매자 지정이 필요한 전용 공간이에요.", 403);
  if (seller.status !== "active") return jsonError("판매가 정지된 판매자 계정이에요. 크루원 운영자에게 문의해 주세요.", 403);

  const body = await readJsonBody(request);
  const action = str(body.action);
  const id = str(body.id);

  if (action === "save") {
    const result = await saveSellerProduct(seller.id, body, id || null);
    if (!result.ok) return jsonError(result.error, result.status);
    revalidatePath("/shop");
    revalidatePath(`/shop/${result.id}`);
    revalidatePath("/seller");
    return jsonOk({ id: result.id });
  }

  if (action === "setStatus") {
    if (!id) return jsonError("상품을 찾을 수 없습니다.", 400);
    const result = await setSellerProductStatus(seller.id, id, body.status);
    if (!result.ok) return jsonError(result.error, result.status);
    revalidatePath("/shop");
    revalidatePath(`/shop/${id}`);
    return jsonOk({ id, status: result.status });
  }

  if (action === "delete") {
    if (!id) return jsonError("상품을 찾을 수 없습니다.", 400);
    const result = await deleteSellerProduct(seller.id, id);
    if (!result.ok) return jsonError(result.error, result.status);
    revalidatePath("/shop");
    revalidatePath("/seller");
    return jsonOk({ id });
  }

  return jsonError("알 수 없는 요청입니다.", 400);
}
