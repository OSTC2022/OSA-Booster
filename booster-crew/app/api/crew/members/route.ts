import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin, isPlatformAdmin, sessionMemberForCrew } from "@/lib/auth";
import { getCrewMembership } from "@/lib/crew-memberships";
import { getDb } from "@/lib/supabase";
import type { CrewTeamRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 크루원 팀 배정 (teamId 없으면 미배정) */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;

  const body = await readJsonBody(request);
  const memberId = str(body.memberId);
  const teamId = str(body.teamId) || null;
  if (!memberId) return jsonError("크루원을 선택해 주세요.");
  const requestedCrewId = str(body.crewId);
  const scoped = requestedCrewId ? sessionMemberForCrew(auth.session, requestedCrewId) : null;
  const crew = (requestedCrewId ? scoped?.membership.crew : auth.session.crew) ?? null;
  const member = (requestedCrewId ? scoped?.member : auth.session.member) ?? auth.session.member;
  if (!crew) return jsonError("소속 크루가 없습니다.", 403);
  if (!(isCrewAdmin(member) || isPlatformAdmin(member))) {
    return jsonError("크루장·운영진만 팀원을 배정할 수 있습니다.", 403);
  }

  const db = getDb();
  const targetMembership = await getCrewMembership(memberId, crew.id);
  if (!targetMembership || (targetMembership.join_status ?? "approved") !== "approved") {
    return jsonError("크루원을 찾을 수 없습니다.", 404);
  }

  if (teamId) {
    const { data: team } = await db
      .from("crew_teams")
      .select("*")
      .eq("id", teamId)
      .eq("crew_id", crew.id)
      .maybeSingle();
    if (!team) return jsonError("팀을 찾을 수 없습니다.", 404);
    void (team as CrewTeamRow);
  }

  const nowIso = new Date().toISOString();
  // 이 크루에서의 팀 배정(crew_memberships) — 주 크루(crew_members 행)면 같이 맞춘다
  const { error } = await db
    .from("crew_memberships")
    .update({ team_id: teamId, updated_at: nowIso })
    .eq("id", targetMembership.id);
  if (error) return jsonError(error.message, 500);
  if (targetMembership.is_primary) {
    await db.from("crew_members").update({ team_id: teamId, updated_at: nowIso }).eq("id", memberId);
  }
  return jsonOk({ memberId, teamId });
}
