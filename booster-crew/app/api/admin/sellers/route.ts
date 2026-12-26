import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { assignSeller, removeSeller, updateSeller } from "@/lib/seller-server";

export const dynamic = "force-dynamic";

/**
 * 총관리자 — 판매자(셀러) 지정·해제·편집 (플랫폼 관리자 전용)
 *  · action=assign { memberId, storeName?, csContact?, bio? } — 회원을 판매자로 지정(이미 판매자면 활성화 + 상점명 갱신)
 *  · action=update { sellerId, storeName?, status?, bio?, csContact?, businessNo?, bankName?, bankAccount?, bankHolder? }
 *  · action=remove { sellerId } — 상품 숨김 처리 후 판매자 해제
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 판매자를 관리할 수 있습니다.", 403);
  }

  const body = await readJsonBody(request);
  const action = str(body.action);

  if (action === "assign") {
    const memberId = str(body.memberId);
    if (!memberId) return jsonError("회원을 선택해 주세요.", 400);
    const result = await assignSeller(memberId, {
      storeName: body.storeName,
      csContact: body.csContact,
      bio: body.bio,
    });
    if (!result.ok) return jsonError(result.error, result.status);
    revalidatePath("/shop");
    revalidatePath("/seller");
    revalidatePath("/admin");
    revalidatePath("/", "layout");
    return jsonOk({ seller: result.seller });
  }

  if (action === "update") {
    const sellerId = str(body.sellerId);
    if (!sellerId) return jsonError("판매자를 선택해 주세요.", 400);
    const result = await updateSeller(sellerId, body);
    if (!result.ok) return jsonError(result.error, result.status);
    revalidatePath("/shop");
    revalidatePath("/seller");
    revalidatePath("/admin");
    revalidatePath("/", "layout");
    return jsonOk({ seller: result.seller });
  }

  if (action === "remove") {
    const sellerId = str(body.sellerId);
    if (!sellerId) return jsonError("판매자를 선택해 주세요.", 400);
    const result = await removeSeller(sellerId);
    if (!result.ok) return jsonError(result.error, result.status);
    revalidatePath("/shop");
    revalidatePath("/seller");
    revalidatePath("/admin");
    revalidatePath("/", "layout");
    return jsonOk({ sellerId });
  }

  return jsonError("알 수 없는 요청입니다.", 400);
}
