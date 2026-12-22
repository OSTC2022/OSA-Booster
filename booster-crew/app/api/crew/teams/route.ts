import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin, isPlatformAdmin, resolveManagedCrew } from "@/lib/auth";
import { getDb } from "@/lib/supabase";
import type { CrewTeamRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * 크루 내부 팀 관리 (크루장·운영진 + 플랫폼 관리자)
 *  · action 없음 / "create" : 팀 생성 { name, color }
 *  · action = "rename"      : 팀 이름(·색상) 수정 { teamId, name, color? }
 *  · action = "delete"      : 팀 삭제 { teamId } — 소속 크루원은 팀 미배정(null)으로 안전 전환
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  // 본문에 crewId 가 있으면 그 크루(운영자 콘솔의 다른 크루) 기준 — 플랫폼 총관리자는 미소속 크루도 가능
  const managed = await resolveManagedCrew(auth.session, str(body.crewId));
  if (!managed) return jsonError("소속 크루가 없습니다.", 403);
  const { member, crew } = managed;
  if (!(isCrewAdmin(member) || isPlatformAdmin(member))) {
    return jsonError("크루장·운영진만 팀을 관리할 수 있습니다.", 403);
  }

  const action = str(body.action) || "create";
  const db = getDb();
  const nowIso = new Date().toISOString();

  if (action === "rename") {
    const teamId = str(body.teamId);
    if (!teamId) return jsonError("팀을 선택해 주세요.");
    const name = str(body.name).replace(/\s+/g, " ");
    if (name.length < 1 || name.length > 20) return jsonError("팀 이름을 1~20자로 입력해 주세요.");
    const color = /^#[0-9a-fA-F]{6}$/.test(str(body.color)) ? str(body.color) : null;

    const { data: teamData } = await db
      .from("crew_teams")
      .select("*")
      .eq("id", teamId)
      .eq("crew_id", crew.id)
      .maybeSingle();
    const team = teamData as CrewTeamRow | null;
    if (!team) return jsonError("팀을 찾을 수 없습니다.", 404);

    const { data: existingTeams } = await db
      .from("crew_teams")
      .select("id, name")
      .eq("crew_id", crew.id);
    const teams = (existingTeams as { id: string; name: string }[]) ?? [];
    if (teams.some((t) => t.id !== teamId && t.name === name)) {
      return jsonError("같은 이름의 팀이 이미 있습니다.", 409);
    }

    const patch: Record<string, unknown> = { name };
    if (color) patch.color = color;
    if (body.description !== undefined) {
      const desc = str(body.description).trim().slice(0, 200);
      patch.description = desc || null;
    }
    const { data, error } = await db
      .from("crew_teams")
      .update(patch)
      .eq("id", teamId)
      .eq("crew_id", crew.id)
      .select("*")
      .single();
    if (error || !data) return jsonError(error?.message ?? "팀 이름을 바꾸지 못했습니다.", 500);
    return jsonOk({ team: data as CrewTeamRow });
  }

  if (action === "delete") {
    const teamId = str(body.teamId);
    if (!teamId) return jsonError("팀을 선택해 주세요.");
    const { data: teamData } = await db
      .from("crew_teams")
      .select("id, name")
      .eq("id", teamId)
      .eq("crew_id", crew.id)
      .maybeSingle();
    if (!teamData) return jsonError("팀을 찾을 수 없습니다.", 404);

    // 소속 크루원은 팀 미배정으로 안전 전환 (다중 크루: 크루_memberships + 주 크루 crew_members)
    const { data: unassignedData, error: unassignError } = await db
      .from("crew_memberships")
      .update({ team_id: null, updated_at: nowIso })
      .eq("crew_id", crew.id)
      .eq("team_id", teamId)
      .select("id");
    if (unassignError) return jsonError(unassignError.message, 500);
    await db
      .from("crew_members")
      .update({ team_id: null, updated_at: nowIso })
      .eq("crew_id", crew.id)
      .eq("team_id", teamId);
    const unassigned = ((unassignedData as { id: string }[]) ?? []).length;

    const { error } = await db.from("crew_teams").delete().eq("id", teamId).eq("crew_id", crew.id);
    if (error) return jsonError(error.message, 500);
    return jsonOk({ deleted: true, teamId, unassigned });
  }

  if (action !== "create") return jsonError("지원하지 않는 요청입니다.");

  const name = str(body.name);
  const color = /^#[0-9a-fA-F]{6}$/.test(str(body.color)) ? str(body.color) : "#3b82f6";
  if (name.length < 1 || name.length > 20) return jsonError("팀 이름을 1~20자로 입력해 주세요.");

  const { data: existingTeams } = await db
    .from("crew_teams")
    .select("id, name")
    .eq("crew_id", crew.id);
  const teams = (existingTeams as { id: string; name: string }[]) ?? [];
  if (teams.some((t) => t.name === name)) return jsonError("같은 이름의 팀이 이미 있습니다.", 409);

  const description = str(body.description).trim().slice(0, 200) || null;
  const { data, error } = await db
    .from("crew_teams")
    .insert({
      crew_id: crew.id,
      name,
      color,
      description,
      sort_order: teams.length + 1,
    })
    .select("*")
    .single();
  if (error || !data) return jsonError(error?.message ?? "팀 생성에 실패했습니다.", 500);
  return jsonOk({ team: data as CrewTeamRow });
}
