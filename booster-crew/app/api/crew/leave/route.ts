import { jsonError, jsonOk, requireSession } from "@/lib/api";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 크루 나가기(탈퇴)
 *  · 일반 크루원·운영진: 무소속으로 전환 (계정은 유지)
 *  · 크루장: 다른 정식 크루원이 있으면 위임 안내 후 거절, 혼자면 크루 정리 후 무소속으로
 */
export async function POST() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member, crew } = auth.session;

  if (!crew || !member.crew_id) {
    return jsonError("소속 크루가 없습니다.");
  }
  if ((member.join_status ?? "approved") !== "approved") {
    return jsonError("승인 대기 중인 가입 신청은 '내 가입 신청 현황'에서 취소할 수 있어요.");
  }

  const db = getDb();
  const nowIso = new Date().toISOString();

  if (member.crew_role === "owner") {
    const { count } = await db
      .from("crew_members")
      .select("id", { count: "exact", head: true })
      .eq("crew_id", crew.id)
      .eq("join_status", "approved")
      .neq("id", member.id);
    if ((count ?? 0) > 0) {
      return jsonError("먼저 다른 크루원에게 크루장을 위임한 뒤 나갈 수 있습니다.", 409);
    }
    // 혼자 남은 크루장 — 본인 계정을 먼저 무소속으로 분리하고 크루 데이터 정리
    const { error: detachError } = await db
      .from("crew_members")
      .update({ crew_id: null, crew_role: "member", team_id: null, join_status: "approved", updated_at: nowIso })
      .eq("id", member.id);
    if (detachError) return jsonError(detachError.message, 500);
    await db.from("crews").update({ owner_member_id: null }).eq("id", crew.id);
    await db.from("crews").delete().eq("id", crew.id);
    return jsonOk({ left: true, crewDeleted: true, redirect: "/home" });
  }

  const { error } = await db
    .from("crew_members")
    .update({ crew_id: null, crew_role: "member", team_id: null, join_status: "approved", updated_at: nowIso })
    .eq("id", member.id);
  if (error) return jsonError(error.message, 500);
  return jsonOk({ left: true, redirect: "/home" });
}
