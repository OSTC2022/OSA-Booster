import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const INQUIRY_TYPES = ["입점", "협찬", "할인쿠폰", "광고"] as const;

/** /shop 입점·제휴 문의 접수 — 누구나(비로그인 포함) 제출 가능 */
export async function POST(request: Request) {
  // 공개 쓰기 — IP당 10회/분
  const limited = await enforceRateLimit(request, "shop:inquiry");
  if (limited) return limited;
  const body = await readJsonBody(request);
  const companyName = str(body.companyName).slice(0, 80);
  const contactName = str(body.contactName).slice(0, 40);
  const contactInfo = str(body.contactInfo).slice(0, 120);
  const inquiryType = str(body.inquiryType);
  const message = str(body.message).slice(0, 2000);

  if (companyName.length < 2) return jsonError("업체명을 2자 이상 입력해 주세요.");
  if (contactName.length < 1) return jsonError("담당자명을 입력해 주세요.");
  if (contactInfo.length < 3) return jsonError("이메일 또는 연락처를 입력해 주세요.");
  if (!(INQUIRY_TYPES as readonly string[]).includes(inquiryType)) {
    return jsonError("문의 유형을 선택해 주세요.");
  }
  if (message.length < 5) return jsonError("문의 내용을 5자 이상 입력해 주세요.");

  const db = getDb();
  const { data, error } = await db
    .from("crew_partner_inquiries")
    .insert({
      company_name: companyName,
      contact_name: contactName,
      contact_info: contactInfo,
      inquiry_type: inquiryType,
      message,
      status: "received",
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("[shop-inquiry] insert", error?.message);
    return jsonError("문의를 접수하지 못했습니다.", 500);
  }
  return jsonOk({ id: (data as { id: string }).id });
}
