import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 공식기록 랭킹 운영자 관리 (플랫폼 관리자 전용)
 *  · action=delete  { id, reason } — 허위/오류 기록 즉시 삭제(행은 이력용으로 보존, status='deleted' + 사유)
 *  · action=restore { id }         — 삭제한 기록 복구
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 공식기록을 관리할 수 있습니다.", 403);
  }

  const body = await readJsonBody(request);
  const action = str(body.action);
  const id = str(body.id);
  if (!id) return jsonError("기록을 찾을 수 없습니다.");
  const db = getDb();
  const { data } = await db.from("crew_official_records").select("id, status").eq("id", id).maybeSingle();
  if (!data) return jsonError("기록을 찾을 수 없습니다.", 404);

  const nowIso = new Date().toISOString();

  if (action === "delete") {
    const reason = str(body.reason).slice(0, 200);
    if (reason.length < 2) return jsonError("삭제 사유를 2자 이상 입력해 주세요.");
    const { error } = await db
      .from("crew_official_records")
      .update({
        status: "deleted",
        delete_reason: reason,
        deleted_by: auth.session.member.id,
        deleted_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", id);
    if (error) return jsonError(error.message, 500);
    revalidatePath("/ranking");
    return jsonOk({ id, status: "deleted", reason });
  }

  if (action === "restore") {
    const { error } = await db
      .from("crew_official_records")
      .update({ status: "active", delete_reason: null, deleted_by: null, deleted_at: null, updated_at: nowIso })
      .eq("id", id);
    if (error) return jsonError(error.message, 500);
    revalidatePath("/ranking");
    return jsonOk({ id, status: "active" });
  }

  return jsonError("알 수 없는 요청입니다.");
}
