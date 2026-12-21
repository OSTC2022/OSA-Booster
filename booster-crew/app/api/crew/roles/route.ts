import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow } from "@/lib/types";

export const dynamic = "force-dynamic";

function roleErrorMessage(message: string): { error: string; status: number } {
  if (message.includes("NOT_AUTHORIZED")) return { error: "크루장만 권한을 변경할 수 있습니다.", status: 403 };
  if (message.includes("TARGET_NOT_MEMBER")) return { error: "같은 크루의 크루원만 지정할 수 있습니다.", status: 404 };
  if (message.includes("ALREADY_OWNER")) return { error: "이미 크루장입니다.", status: 409 };
  if (message.includes("CANNOT_CHANGE_OWNER")) {
    return { error: "크루장은 [크루장 넘기기]로 변경해 주세요.", status: 409 };
  }
  if (message.includes("INVALID_ROLE")) return { error: "역할 값이 올바르지 않습니다.", status: 400 };
  if (message.includes("CREW_NOT_FOUND")) return { error: "크루를 찾을 수 없습니다.", status: 404 };
  return { error: "권한을 변경하지 못했습니다.", status: 500 };
}

/**
 * 크루 내부 역할 관리 (크루장 전용)
 *  · action = "set-role": 크루원 ↔ 운영진(manager) 임명/해제
 *  · action = "transfer": 다른 크루원에게 크루장(owner) 위임 + 본인은 운영진/일반 크루원으로 전환
 *  두 동작 모두 DB 함수(SECURITY DEFINER) 안에서 원자적으로 처리한다.
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member, crew } = auth.session;
  if (!crew) return jsonError("소속 크루가 없습니다.", 403);

  const body = await readJsonBody(request);
  const action = str(body.action);
  const memberId = str(body.memberId);
  if (!memberId) return jsonError("대상 크루원을 선택해 주세요.");

  // 이 크루 안에서의 관리자(크루장)만 — 플랫폼 총괄은 /admin 에서 전체 크루 대상으로 처리
  const isCrewOwner = member.crew_role === "owner";
  if (!isCrewOwner && !isPlatformAdmin(member)) {
    return jsonError("크루장만 운영진 임명·크루장 위임을 할 수 있습니다.", 403);
  }

  const db = getDb();
  if (action === "set-role") {
    const role = str(body.role);
    if (role !== "manager" && role !== "member") {
      return jsonError("역할 값이 올바르지 않습니다.");
    }
    const { data, error } = await db.rpc("crew_set_member_role", {
      p_crew_id: crew.id,
      p_actor_member_id: member.id,
      p_target_member_id: memberId,
      p_role: role,
    });
    if (error) {
      const mapped = roleErrorMessage(error.message ?? "");
      return jsonError(mapped.error, mapped.status);
    }
    const result = (data ?? {}) as { member_name?: string; role?: string };
    return jsonOk({
      action,
      memberId,
      memberName: result.member_name ?? null,
      role,
    });
  }

  if (action === "transfer") {
    const demoteTo = str(body.demoteTo) === "member" ? "member" : "manager";
    const { data: target } = await db
      .from("crew_members")
      .select("id, name, crew_id")
      .eq("id", memberId)
      .eq("crew_id", crew.id)
      .maybeSingle();
    if (!target) return jsonError("같은 크루의 크루원만 크루장을 넘길 수 있습니다.", 404);

    const { data, error } = await db.rpc("crew_transfer_owner", {
      p_crew_id: crew.id,
      p_actor_member_id: member.id,
      p_target_member_id: memberId,
      p_demote_to: demoteTo,
    });
    if (error) {
      const mapped = roleErrorMessage(error.message ?? "");
      return jsonError(mapped.error, mapped.status);
    }
    const result = (data ?? {}) as { owner_name?: string; demoted_to?: string };
    return jsonOk({
      action,
      ownerMemberId: memberId,
      ownerName: result.owner_name ?? (target as CrewMemberRow).name,
      demotedTo: result.demoted_to ?? demoteTo,
    });
  }

  return jsonError("알 수 없는 요청입니다.");
}
