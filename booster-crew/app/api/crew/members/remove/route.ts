import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isApprovedMember, isCrewAdmin } from "@/lib/auth";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 크루원 내보내기 — 크루장·운영진(운영진은 일반 크루원만 내보내기 가능) → 무소속 전환 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member, crew } = auth.session;
  if (!crew) return jsonError("소속 크루가 없습니다.", 403);
  if (!isApprovedMember(member) || !isCrewAdmin(member)) {
    return jsonError("크루장·운영진만 크루원을 내보낼 수 있습니다.", 403);
  }

  const body = await readJsonBody(request);
  const memberId = str(body.memberId);
  if (!memberId) return jsonError("내보낼 크루원을 선택해 주세요.");
  if (memberId === member.id) return jsonError("본인은 '크루 나가기'를 이용해 주세요.");

  const db = getDb();
  const { data: targetData } = await db
    .from("crew_members")
    .select("id, name, crew_id, crew_role, join_status")
    .eq("id", memberId)
    .eq("crew_id", crew.id)
    .maybeSingle();
  const target = targetData as { id: string; name: string; crew_role: string; join_status?: string } | null;
  if (!target) return jsonError("크루원을 찾을 수 없습니다.", 404);
  if (target.crew_role === "owner") return jsonError("크루장은 내보낼 수 없습니다. 크루장 위임을 이용해 주세요.", 409);
  if (target.crew_role === "manager" && member.crew_role !== "owner") {
    return jsonError("운영진 내보내기는 크루장만 할 수 있습니다.", 403);
  }

  const { error } = await db
    .from("crew_members")
    .update({ crew_id: null, crew_role: "member", team_id: null, join_status: "approved", updated_at: new Date().toISOString() })
    .eq("id", memberId)
    .eq("crew_id", crew.id);
  if (error) return jsonError(error.message, 500);
  return jsonOk({ removed: true, memberId, name: target.name });
}
