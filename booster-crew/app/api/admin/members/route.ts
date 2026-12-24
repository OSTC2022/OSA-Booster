import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { listMembershipsForMember, removeCrewMembership } from "@/lib/crew-memberships";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 플랫폼 총관리자 전용 — 전체 회원 크루 배정 · 이동 · 역할 변경 · 크루에서 추방
 *
 *  · action = "assign" : 회원의 주 크루(crew_members.crew_id)를 선택한 크루로 배정/이동하고
 *                        그 크루에서의 역할(member/manager/owner)을 맞춘다.
 *      - 무소속(crew_id null) → 선택한 크루에 배정
 *      - 다른 크루 소속 → 기존 주 크루 소속(crew_memberships.is_primary)을 해제하고 새 크루로 이동
 *        (나머지 두 번째 크루 소속은 그대로 유지 — 최대 2개 크루)
 *      - 역할을 크루장(owner)으로 지정하면 기존 크루장은 운영진으로 전환(crew_transfer_owner RPC)
 *  · action = "remove" : 선택한 크루에서 해당 회원의 소속(crew_memberships 행)만 해제한다.
 *      - 주 크루였으면 남은 다른 크루를 주 크루로 승격, 없으면 무소속(crew_id null)
 *      - 계정(crew_members 행) 자체는 삭제하지 않는다.
 *  · 서버 세션 기준 platform_role === 'admin' 만 허용 (비로그인 401 · 일반 회원/크루장 403)
 *  · 총관리자(platform_role === 'admin') 계정은 실수 방지를 위해 배정·이동·추방·역할 변경을 차단
 *  · 크루장(owner)은 먼저 크루장을 넘긴 뒤에만 이동·추방 가능
 *  · crew_members 를 먼저 갱신하면 DB 트리거(crew_members_sync_membership)가
 *    이전 주 크루 멤버십 삭제 + 새 크루 멤버십 생성/역할·상태 동기화를 처리하고,
 *    이어서 주 크루(is_primary)·대항전 대표 크루(is_competition_crew) 1개 규칙을 정리한다.
 */

const ROLES = ["member", "manager", "owner"] as const;
type Role = (typeof ROLES)[number];
const ROLE_LABEL: Record<Role, string> = { member: "크루원", manager: "운영진", owner: "크루장" };

type MemberLite = {
  id: string;
  name: string;
  username: string | null;
  crew_id: string | null;
  crew_role: string;
  platform_role: string;
  join_status: string | null;
};

type CrewLite = { id: string; name: string; owner_member_id: string | null };

function refreshAdmin() {
  revalidatePath("/admin");
  revalidatePath("/", "layout");
}

export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 총관리자만 회원의 크루 배정·이동·추방을 할 수 있습니다.", 403);
  }

  const body = await readJsonBody(request);
  const action = str(body.action);
  const memberId = str(body.memberId);
  const crewId = str(body.crewId);
  if (action !== "assign" && action !== "remove") return jsonError("알 수 없는 요청입니다.");
  if (!memberId) return jsonError("회원을 선택해 주세요.");
  if (!crewId) return jsonError("크루를 선택해 주세요.");

  const db = getDb();
  const [{ data: memberData }, { data: crewData }] = await Promise.all([
    db
      .from("crew_members")
      .select("id, name, username, crew_id, crew_role, platform_role, join_status")
      .eq("id", memberId)
      .maybeSingle(),
    db.from("crews").select("id, name, owner_member_id").eq("id", crewId).maybeSingle(),
  ]);
  const member = memberData as MemberLite | null;
  const crew = crewData as CrewLite | null;
  if (!member) return jsonError("회원을 찾을 수 없습니다.", 404);
  if (!crew) return jsonError("크루를 찾을 수 없습니다.", 404);

  // 총관리자(플랫폼 관리자) 계정 보호 — 실수로 추방·강등되지 않도록 서버에서 명확히 차단
  if (member.platform_role === "admin" || member.id === auth.session.member.id) {
    return jsonError("총관리자 보호 계정은 크루 배정·이동·추방·역할 변경을 할 수 없습니다.", 403);
  }

  const memberships = await listMembershipsForMember(memberId);
  const targetMs = memberships.find((m) => m.crew_id === crewId) ?? null;
  const primaryMs = memberships.find((m) => m.is_primary) ?? null;

  // ── 크루에서 추방(소속 해제) ───────────────────────────────────────────────
  if (action === "remove") {
    if (!targetMs) return jsonError("이 회원은 선택한 크루 소속이 아닙니다.", 404);
    if (targetMs.role === "owner" || crew.owner_member_id === memberId) {
      return jsonError(
        `[${crew.name}] 크루장은 추방할 수 없습니다. 먼저 다른 크루원에게 크루장을 지정한 뒤 추방해 주세요.`,
        409,
      );
    }
    const result = await removeCrewMembership(memberId, crewId);
    if (!result.removed) return jsonError("크루에서 추방하지 못했습니다.", 500);
    refreshAdmin();
    return jsonOk({
      action,
      memberId,
      memberName: member.name,
      crewId,
      crewName: crew.name,
      promotedPrimaryCrewId: result.promotedPrimaryCrewId,
      promotedCompetitionCrewId: result.promotedCompetitionCrewId,
    });
  }

  // ── 크루 배정 / 이동 / 역할 변경 ────────────────────────────────────────────
  const role = (str(body.role) || "member") as Role;
  if (!ROLES.includes(role)) return jsonError("역할 값이 올바르지 않습니다.");

  const moving = primaryMs?.crew_id !== crewId;
  const isTargetOwner = targetMs?.role === "owner" || crew.owner_member_id === memberId;

  // 다른 크루(주 크루)의 크루장은 먼저 위임해야 이동할 수 있다
  if (moving && primaryMs && primaryMs.role === "owner") {
    return jsonError(
      "이 회원은 다른 크루의 크루장입니다. 먼저 [크루장 지정/변경]으로 다른 크루원에게 크루장을 넘긴 뒤 이동해 주세요.",
      409,
    );
  }
  // 현재 크루장의 역할을 일반/운영진으로 내리는 것은 크루장 위임으로만
  if (isTargetOwner && role !== "owner") {
    return jsonError(
      "크루장 역할은 [크루장 지정/변경]으로 다른 크루원에게 크루장을 넘긴 뒤에 변경할 수 있습니다.",
      409,
    );
  }

  const nowIso = new Date().toISOString();
  // 크루장(owner): 기존 크루장이면 그대로 owner, 새 크루장이면 먼저 manager 로 둔 뒤 RPC 로 위임한다
  const crewRoleForRow = role === "owner" ? (isTargetOwner ? "owner" : "manager") : role;

  // 1) crew_members 갱신 — DB 트리거가 멤버십 삭제/생성/역할·상태를 자동 동기화
  const { error: memberError } = await db
    .from("crew_members")
    .update({
      crew_id: crewId,
      crew_role: crewRoleForRow,
      team_id: null,
      join_status: "approved",
      updated_at: nowIso,
    })
    .eq("id", memberId);
  if (memberError) {
    console.error("[admin/members] update crew_members", memberError.message);
    return jsonError(`회원의 크루 소속을 변경하지 못했습니다: ${memberError.message}`, 500);
  }

  // 2) 주 크루 · 대항전 대표 크루 1개 규칙 정리 (유니크 부분 인덱스 때문에 먼저 해제 후 지정)
  await db
    .from("crew_memberships")
    .update({ is_primary: false, updated_at: nowIso })
    .eq("member_id", memberId)
    .neq("crew_id", crewId);
  await db
    .from("crew_memberships")
    .update({ is_competition_crew: false, updated_at: nowIso })
    .eq("member_id", memberId)
    .neq("crew_id", crewId);

  const { data: targetAfter } = await db
    .from("crew_memberships")
    .select("id")
    .eq("member_id", memberId)
    .eq("crew_id", crewId)
    .maybeSingle();

  if (targetAfter) {
    const { error: msError } = await db
      .from("crew_memberships")
      .update({
        role: crewRoleForRow,
        team_id: null,
        join_status: "approved",
        is_primary: true,
        is_competition_crew: true,
        updated_at: nowIso,
      })
      .eq("id", (targetAfter as { id: string }).id);
    if (msError) {
      console.error("[admin/members] update membership", msError.message);
      return jsonError(`크루 소속 정보를 정리하지 못했습니다: ${msError.message}`, 500);
    }
  } else {
    // 방어: 트리거가 멤버십을 만들지 못한 경우 직접 생성
    const { error: insError } = await db.from("crew_memberships").insert({
      member_id: memberId,
      crew_id: crewId,
      role: crewRoleForRow,
      team_id: null,
      join_status: "approved",
      is_primary: true,
      is_competition_crew: true,
      joined_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    });
    if (insError) {
      console.error("[admin/members] insert membership", insError.message);
      return jsonError(`크루 소속 정보를 저장하지 못했습니다: ${insError.message}`, 500);
    }
  }

  // 3) 크루장(owner) 지정 — 기존 크루장은 운영진으로 전환
  if (role === "owner" && !isTargetOwner) {
    const { error: transferError } = await db.rpc("crew_transfer_owner", {
      p_crew_id: crewId,
      p_actor_member_id: auth.session.member.id,
      p_target_member_id: memberId,
      p_demote_to: "manager",
    });
    if (transferError) {
      console.error("[admin/members] crew_transfer_owner", transferError.message);
      return jsonError(`크루장 지정에 실패했습니다: ${transferError.message}`, 500);
    }
  } else if (role === "owner" && crew.owner_member_id !== memberId) {
    // 이미 크루장 역할이지만 crews.owner_member_id 가 비어/다른 경우 — 연결만 맞춘다
    await db.from("crews").update({ owner_member_id: memberId, updated_at: nowIso }).eq("id", crewId);
  }
  if (role === "owner") {
    // 이 크루의 다른 owner 멤버십·레코드도 운영진으로 정리(다중 크루 크루장이던 경우 포함)
    await db
      .from("crew_memberships")
      .update({ role: "manager", updated_at: nowIso })
      .eq("crew_id", crewId)
      .eq("role", "owner")
      .neq("member_id", memberId);
    await db
      .from("crew_members")
      .update({ crew_role: "manager", updated_at: nowIso })
      .eq("crew_id", crewId)
      .eq("crew_role", "owner")
      .neq("id", memberId);
  }

  // 4) 가민 연결 행의 대표 크루도 새 주 크루를 따라간다
  await db
    .from("crew_garmin_connections")
    .update({ crew_id: crewId, updated_at: nowIso })
    .eq("member_id", memberId);

  refreshAdmin();
  return jsonOk({
    action,
    memberId,
    memberName: member.name,
    crewId,
    crewName: crew.name,
    role,
    roleLabel: ROLE_LABEL[role],
    moved: moving,
  });
}
