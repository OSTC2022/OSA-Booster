import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin, isPlatformAdmin, resolveManagedCrew } from "@/lib/auth";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 공개 캘린더 비로그인 참여 체크(RSVP) 운영진 관리 — 크루장·운영진·플랫폼 관리자만
 *  · DELETE /api/crew/calendar-rsvps  { crewId, id }
 *      → 해당 크루의 참여 체크 1건 삭제 (공개 캘린더 /cal/{token} · 크루방 캘린더의 명단에서 ✕)
 */
export async function DELETE(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const crewId = str(body.crewId);
  const id = str(body.id);
  if (!UUID_RE.test(crewId) || !UUID_RE.test(id)) {
    return jsonError("삭제할 참여 체크를 확인해 주세요.", 400);
  }

  const managed = await resolveManagedCrew(auth.session, crewId);
  if (!managed) return jsonError("이 크루의 운영진만 참여 체크를 관리할 수 있습니다.", 403);
  if (!(isCrewAdmin(managed.member) || isPlatformAdmin(managed.member))) {
    return jsonError("크루장·운영진만 참여 체크를 삭제할 수 있습니다.", 403);
  }

  const { data, error } = await getDb()
    .from("crew_event_rsvps")
    .delete()
    .eq("id", id)
    .eq("crew_id", managed.crew.id)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("[crew/calendar-rsvps] delete", error.message);
    return jsonError("참여 체크를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }
  if (!data) return jsonError("이미 삭제되었거나 찾을 수 없는 참여 체크입니다.", 404);
  return jsonOk({ deletedId: id });
}
