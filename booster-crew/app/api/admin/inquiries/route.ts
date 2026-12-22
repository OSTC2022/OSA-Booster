import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const STATUSES = ["received", "reviewing", "done"] as const;

/** 제휴 문의 상태 변경 (플랫폼 관리자 전용) */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 볼 수 있습니다.", 403);
  }
  const body = await readJsonBody(request);
  const id = str(body.id);
  const status = str(body.status);
  if (!id) return jsonError("문의를 선택해 주세요.");
  if (!(STATUSES as readonly string[]).includes(status)) return jsonError("상태 값이 올바르지 않습니다.");

  const db = getDb();
  const { error } = await db
    .from("crew_partner_inquiries")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return jsonError(error.message, 500);
  return jsonOk({ id, status });
}
