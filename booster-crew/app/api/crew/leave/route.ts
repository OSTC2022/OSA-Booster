import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { clearActiveCrewCookie, sessionMembershipForCrew } from "@/lib/auth";
import { removeCrewMembership } from "@/lib/crew-memberships";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 크루 나가기(탈퇴)
 *  · 지금 보고 있는(활성) 크루의 crew_memberships 행만 삭제한다 — 다른 소속 크루는 그대로 유지된다.
 *  · 남은 크루가 있으면 그 중 주 크루(primary) + (필요하면) 대항전 대표 크루로 자동 승격한다.
 *  · 크루장: 다른 정식 크루원이 있으면 위임 안내 후 거절, 혼자면 크루 정리 후 나간다.
 */
export async function POST(request?: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;
  // 요청 본문에 crewId 가 있으면 그 크루(2번째 크루방 등), 없으면 현재 활성 크루를 나간다
  const body = request ? await readJsonBody(request) : {};
  const requestedCrewId = str(body.crewId) || null;
  const targetCrewId = requestedCrewId || auth.session.crew?.id || member.crew_id || null;
  const membership = targetCrewId ? sessionMembershipForCrew(auth.session, targetCrewId) : null;
  const crew = membership?.crew ?? auth.session.crew;

  if (!crew || !targetCrewId || !membership) {
    return jsonError("소속 크루가 없습니다.");
  }
  if ((membership.joinStatus ?? "approved") !== "approved") {
    return jsonError("승인 대기 중인 가입 신청은 '내 가입 신청 현황'에서 취소할 수 있어요.");
  }

  const db = getDb();
  const nowIso = new Date().toISOString();
  const isOwner = membership.role === "owner" || crew.owner_member_id === member.id;

  if (isOwner) {
    const { data: others } = await db
      .from("crew_memberships")
      .select("member_id")
      .eq("crew_id", crew.id)
      .eq("join_status", "approved")
      .neq("member_id", member.id);
    if ((others?.length ?? 0) > 0) {
      return jsonError("먼저 다른 크루원에게 크루장을 위임한 뒤 나갈 수 있습니다.", 409);
    }
    // 혼자 남은 크루장 — 이 크루 소속을 정리(다른 크루가 있으면 그쪽이 주 크루로 승격)하고 크루 데이터 삭제
    await removeCrewMembership(member.id, crew.id);
    await db.from("crew_memberships").delete().eq("crew_id", crew.id);
    await db.from("crews").update({ owner_member_id: null }).eq("id", crew.id);
    await db.from("crews").delete().eq("id", crew.id);
    const response = jsonOk({ left: true, crewDeleted: true, redirect: "/home" });
    clearActiveCrewCookie(response);
    return response;
  }

  const result = await removeCrewMembership(member.id, crew.id);
  if (!result.removed) return jsonError("크루 탈퇴에 실패했습니다.", 500);

  // 남은 소속 크루 목록
  const { data: leftRows } = await db
    .from("crew_memberships")
    .select("crew_id, is_primary, is_competition_crew")
    .eq("member_id", member.id)
    .eq("join_status", "approved");
  const remainingCrewIds = ((leftRows as { crew_id: string }[] | null) ?? []).map((r) => r.crew_id);
  const response = jsonOk({
    left: true,
    crewDeleted: false,
    remainingCrewCount: remainingCrewIds.length,
    promotedPrimaryCrewId: result.promotedPrimaryCrewId,
    promotedCompetitionCrewId: result.promotedCompetitionCrewId,
    redirect: "/home",
  });
  clearActiveCrewCookie(response);
  return response;
}
