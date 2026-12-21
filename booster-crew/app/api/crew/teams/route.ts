import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin } from "@/lib/auth";
import { getDb } from "@/lib/supabase";
import type { CrewTeamRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 크루 내부 팀 생성 (크루장/매니저) */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member, crew } = auth.session;
  if (!crew) return jsonError("소속 크루가 없습니다.", 403);
  if (!isCrewAdmin(member)) return jsonError("크루장만 팀을 만들 수 있습니다.", 403);

  const body = await readJsonBody(request);
  const name = str(body.name);
  const color = /^#[0-9a-fA-F]{6}$/.test(str(body.color)) ? str(body.color) : "#3b82f6";
  if (name.length < 1 || name.length > 20) return jsonError("팀 이름을 1~20자로 입력해 주세요.");

  const db = getDb();
  const { data: existingTeams } = await db
    .from("crew_teams")
    .select("id, name")
    .eq("crew_id", crew.id);
  const teams = (existingTeams as { id: string; name: string }[]) ?? [];
  if (teams.some((t) => t.name === name)) return jsonError("같은 이름의 팀이 이미 있습니다.", 409);

  const { data, error } = await db
    .from("crew_teams")
    .insert({
      crew_id: crew.id,
      name,
      color,
      sort_order: teams.length + 1,
    })
    .select("*")
    .single();
  if (error || !data) return jsonError(error?.message ?? "팀 생성에 실패했습니다.", 500);
  return jsonOk({ team: data as CrewTeamRow });
}
