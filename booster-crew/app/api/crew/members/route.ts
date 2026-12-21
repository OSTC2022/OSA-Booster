import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin, isPlatformAdmin } from "@/lib/auth";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow, CrewTeamRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 크루원 팀 배정 (teamId 없으면 미배정) */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member, crew } = auth.session;
  if (!crew) return jsonError("소속 크루가 없습니다.", 403);
  if (!(isCrewAdmin(member) || isPlatformAdmin(member))) {
    return jsonError("크루장·운영진만 팀원을 배정할 수 있습니다.", 403);
  }

  const body = await readJsonBody(request);
  const memberId = str(body.memberId);
  const teamId = str(body.teamId) || null;
  if (!memberId) return jsonError("크루원을 선택해 주세요.");

  const db = getDb();
  const { data: targetData } = await db
    .from("crew_members")
    .select("*")
    .eq("id", memberId)
    .eq("crew_id", crew.id)
    .maybeSingle();
  const target = targetData as CrewMemberRow | null;
  if (!target) return jsonError("크루원을 찾을 수 없습니다.", 404);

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

  const { error } = await db
    .from("crew_members")
    .update({ team_id: teamId, updated_at: new Date().toISOString() })
    .eq("id", memberId)
    .eq("crew_id", crew.id);
  if (error) return jsonError(error.message, 500);
  return jsonOk({ memberId, teamId });
}
