import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { getSession, isApprovedMember, isCrewAdmin } from "@/lib/auth";
import { parseChallengeInput } from "@/lib/challenges";
import { getDb } from "@/lib/supabase";
import type { CrewChallengeRow, CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";

async function requireCrewSession(crewId: string) {
  const session = await getSession();
  if (!session) return { error: jsonError("로그인이 필요합니다.", 401) } as const;
  if (!crewId || session.member.crew_id !== crewId || session.crew?.id !== crewId || !isApprovedMember(session.member)) {
    return { error: jsonError("이 크루의 크루원만 이용할 수 있습니다.", 403) } as const;
  }
  return { session, crew: session.crew, member: session.member } as const;
}

async function resolveCrew(crewId: string): Promise<CrewRow | null> {
  const db = getDb();
  const { data } = await db.from("crews").select("*").eq("id", crewId).maybeSingle();
  return (data as CrewRow | null) ?? null;
}

/**
 * 크루방 내부 마일리지 챌린지 관리 API
 *  · create  : 챌린지 생성 + 즉시 시작([챌린지 시작])  — 크루장·운영진 전용
 *  · update  : 진행 중인 챌린지 규칙 수정              — 크루장·운영진 전용
 *  · end     : 진행 중인 챌린지 종료([종료])            — 크루장·운영진 전용
 *  · delete  : 챌린지 삭제                             — 크루장·운영진 전용
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  const crewId = str(body.crewId);
  const action = str(body.action);
  const auth = await requireCrewSession(crewId);
  if ("error" in auth) return auth.error;
  const { member } = auth;

  if (!isCrewAdmin(member)) {
    return jsonError("크루장·운영진만 챌린지를 운영할 수 있습니다.", 403);
  }

  const crew = await resolveCrew(crewId);
  if (!crew) return jsonError("크루를 찾을 수 없습니다.", 404);

  const db = getDb();
  const nowIso = new Date().toISOString();

  switch (action) {
    case "create": {
      const parsed = parseChallengeInput(body);
      if (!parsed.ok) return jsonError(parsed.error);
      const v = parsed.value;

      const { data: active } = await db
        .from("crew_challenges")
        .select("id, title")
        .eq("crew_id", crewId)
        .eq("status", "active")
        .maybeSingle();
      if (active) {
        return jsonError("이미 진행 중인 챌린지가 있습니다. 먼저 종료한 뒤 새 챌린지를 시작해 주세요.", 409);
      }

      const { data, error } = await db
        .from("crew_challenges")
        .insert({
          crew_id: crewId,
          title: v.title,
          mode: v.mode,
          start_date: v.startDate,
          end_date: v.endDate,
          target_km: v.targetKm,
          min_distance_km: v.minDistanceKm,
          activity_scope: v.scope,
          reward_text: v.rewardText || null,
          status: "active",
          created_by: member.id,
        })
        .select("*")
        .single();
      if (error) {
        if (error.code === "42P01" || error.code === "PGRST205") {
          return jsonError("챌린지 테이블이 아직 준비되지 않았습니다.", 500);
        }
        if (error.code === "23505") {
          return jsonError("이미 진행 중인 챌린지가 있습니다. 먼저 종료해 주세요.", 409);
        }
        console.error("[challenges] create", error.message);
        return jsonError("챌린지를 시작하지 못했습니다.", 500);
      }
      return jsonOk({ challenge: data as CrewChallengeRow });
    }

    case "update": {
      const challengeId = str(body.challengeId);
      if (!challengeId) return jsonError("챌린지를 선택해 주세요.");
      const parsed = parseChallengeInput(body);
      if (!parsed.ok) return jsonError(parsed.error);
      const v = parsed.value;

      const { data: existingData } = await db
        .from("crew_challenges")
        .select("*")
        .eq("id", challengeId)
        .eq("crew_id", crewId)
        .maybeSingle();
      const existing = existingData as CrewChallengeRow | null;
      if (!existing) return jsonError("챌린지를 찾을 수 없습니다.", 404);
      if (existing.status !== "active") return jsonError("종료된 챌린지는 수정할 수 없습니다.", 400);

      const { data, error } = await db
        .from("crew_challenges")
        .update({
          title: v.title,
          mode: v.mode,
          start_date: v.startDate,
          end_date: v.endDate,
          target_km: v.targetKm,
          min_distance_km: v.minDistanceKm,
          activity_scope: v.scope,
          reward_text: v.rewardText || null,
          updated_at: nowIso,
        })
        .eq("id", challengeId)
        .eq("crew_id", crewId)
        .select("*")
        .single();
      if (error || !data) {
        console.error("[challenges] update", error?.message);
        return jsonError("챌린지 규칙을 수정하지 못했습니다.", 500);
      }
      return jsonOk({ challenge: data as CrewChallengeRow });
    }

    case "end": {
      const challengeId = str(body.challengeId);
      if (!challengeId) return jsonError("챌린지를 선택해 주세요.");
      const { data: existingData } = await db
        .from("crew_challenges")
        .select("*")
        .eq("id", challengeId)
        .eq("crew_id", crewId)
        .maybeSingle();
      const existing = existingData as CrewChallengeRow | null;
      if (!existing) return jsonError("챌린지를 찾을 수 없습니다.", 404);
      if (existing.status === "ended") return jsonError("이미 종료된 챌린지입니다.", 400);

      const { data, error } = await db
        .from("crew_challenges")
        .update({ status: "ended", ended_at: nowIso, ended_by: member.id, updated_at: nowIso })
        .eq("id", challengeId)
        .eq("crew_id", crewId)
        .select("*")
        .single();
      if (error || !data) {
        console.error("[challenges] end", error?.message);
        return jsonError("챌린지를 종료하지 못했습니다.", 500);
      }
      return jsonOk({ challenge: data as CrewChallengeRow });
    }

    case "delete": {
      const challengeId = str(body.challengeId);
      if (!challengeId) return jsonError("챌린지를 선택해 주세요.");
      const { data: existingData } = await db
        .from("crew_challenges")
        .select("id, crew_id")
        .eq("id", challengeId)
        .eq("crew_id", crewId)
        .maybeSingle();
      if (!existingData) return jsonError("챌린지를 찾을 수 없습니다.", 404);
      const { error } = await db
        .from("crew_challenges")
        .delete()
        .eq("id", challengeId)
        .eq("crew_id", crewId);
      if (error) {
        console.error("[challenges] delete", error.message);
        return jsonError("챌린지를 삭제하지 못했습니다.", 500);
      }
      return jsonOk({ deleted: true });
    }

    default:
      return jsonError("지원하지 않는 요청입니다.");
  }
}
