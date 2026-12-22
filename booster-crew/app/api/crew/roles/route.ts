import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin, sessionMemberForCrew } from "@/lib/auth";
import { setCrewMemberRole, transferCrewOwner } from "@/lib/crew-memberships";

export const dynamic = "force-dynamic";

function roleErrorMessage(code: string): { error: string; status: number } {
  if (code === "NOT_AUTHORIZED") return { error: "크루장만 권한을 변경할 수 있습니다.", status: 403 };
  if (code === "TARGET_NOT_MEMBER") return { error: "같은 크루의 크루원만 지정할 수 있습니다.", status: 404 };
  if (code === "ALREADY_OWNER") return { error: "이미 크루장입니다.", status: 409 };
  if (code === "CANNOT_CHANGE_OWNER") {
    return { error: "크루장은 [크루장 넘기기]로 변경해 주세요.", status: 409 };
  }
  if (code === "INVALID_ROLE") return { error: "역할 값이 올바르지 않습니다.", status: 400 };
  if (code === "CREW_NOT_FOUND") return { error: "크루를 찾을 수 없습니다.", status: 404 };
  return { error: "권한을 변경하지 못했습니다.", status: 500 };
}

/**
 * 크루 내부 역할 관리 (크루장 전용)
 *  · action = "set-role": 크루원 ↔ 운영진(manager) 임명/해제
 *  · action = "transfer": 다른 크루원에게 크루장(owner) 위임 + 본인은 운영진/일반 크루원으로 전환
 *  다중 크루(crew_memberships) 기준으로 이 크루에서의 역할만 바꾼다 — 다른 소속 크루의 역할에는 영향 없음.
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const action = str(body.action);
  const memberId = str(body.memberId);
  if (!memberId) return jsonError("대상 크루원을 선택해 주세요.");

  // 본문에 crewId 가 있으면 그 크루(2번째 크루방 등) 기준, 없으면 현재 활성 크루
  const requestedCrewId = str(body.crewId);
  const scoped = requestedCrewId ? sessionMemberForCrew(auth.session, requestedCrewId) : null;
  const crew = (requestedCrewId ? scoped?.membership.crew : auth.session.crew) ?? null;
  const member = (requestedCrewId ? scoped?.member : auth.session.member) ?? auth.session.member;
  if (!crew || !member) return jsonError("소속 크루가 없습니다.", 403);

  // 이 크루 안에서의 관리자(크루장)만 — 플랫폼 총괄은 /admin 에서 전체 크루 대상으로 처리
  const isCrewOwner = member.crew_role === "owner";
  if (!isCrewOwner && !isPlatformAdmin(member)) {
    return jsonError("크루장만 운영진 임명·크루장 위임을 할 수 있습니다.", 403);
  }

  if (action === "set-role") {
    const role = str(body.role);
    if (role !== "manager" && role !== "member") {
      return jsonError("역할 값이 올바르지 않습니다.");
    }
    const result = await setCrewMemberRole({
      crewId: crew.id,
      actorMemberId: member.id,
      targetMemberId: memberId,
      role,
    });
    if (!result.ok) {
      const mapped = roleErrorMessage(result.code);
      return jsonError(mapped.error, mapped.status);
    }
    return jsonOk({
      action,
      memberId,
      memberName: result.memberName ?? null,
      role,
    });
  }

  if (action === "transfer") {
    const demoteTo = str(body.demoteTo) === "member" ? "member" : "manager";
    const result = await transferCrewOwner({
      crewId: crew.id,
      actorMemberId: member.id,
      targetMemberId: memberId,
      demoteTo,
    });
    if (!result.ok) {
      const mapped = roleErrorMessage(result.code);
      return jsonError(mapped.error, mapped.status);
    }
    return jsonOk({
      action,
      ownerMemberId: memberId,
      ownerName: result.memberName ?? null,
      demotedTo: result.demotedTo ?? demoteTo,
    });
  }

  return jsonError("알 수 없는 요청입니다.");
}
