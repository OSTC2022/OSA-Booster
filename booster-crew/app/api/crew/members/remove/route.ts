import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin, isPlatformAdmin, resolveManagedCrew } from "@/lib/auth";
import { getCrewMembership, removeCrewMembership } from "@/lib/crew-memberships";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 크루원 내보내기 — 크루장·운영진(운영진은 일반 크루원만 내보내기 가능). 이 크루 소속(crew_memberships)만 삭제 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;

  const body = await readJsonBody(request);
  const memberId = str(body.memberId);
  if (!memberId) return jsonError("내보낼 크루원을 선택해 주세요.");
  if (memberId === auth.session.member.id) return jsonError("본인은 '크루 나가기'를 이용해 주세요.");

  // 본문에 crewId 가 있으면 그 크루(2번째 크루방·운영자 콘솔의 다른 크루) 기준, 없으면 현재 활성 크루
  // 플랫폼 총관리자는 소속이 아닌 크루도 바로 내보내기를 할 수 있다.
  const managed = await resolveManagedCrew(auth.session, str(body.crewId));
  if (!managed) return jsonError("소속 크루가 없습니다.", 403);
  const { crew, member } = managed;
  const platformAdmin = isPlatformAdmin(member);
  if ((member.join_status ?? "approved") !== "approved" || !(isCrewAdmin(member) || platformAdmin)) {
    return jsonError("크루장·운영진만 크루원을 내보낼 수 있습니다.", 403);
  }

  const targetMembership = await getCrewMembership(memberId, crew.id);
  if (!targetMembership || (targetMembership.join_status ?? "approved") !== "approved") {
    return jsonError("크루원을 찾을 수 없습니다.", 404);
  }
  if (targetMembership.role === "owner") {
    return jsonError("크루장은 내보낼 수 없습니다. 크루장 위임을 이용해 주세요.", 409);
  }
  if (targetMembership.role === "manager" && member.crew_role !== "owner" && !platformAdmin) {
    return jsonError("운영진 내보내기는 크루장만 할 수 있습니다.", 403);
  }

  const db = getDb();
  const { data: targetData } = await db.from("crew_members").select("name").eq("id", memberId).maybeSingle();
  const name = (targetData as { name?: string } | null)?.name ?? "크루원";

  const result = await removeCrewMembership(memberId, crew.id);
  if (!result.removed) return jsonError("크루원을 내보내지 못했습니다.", 500);
  return jsonOk({ removed: true, memberId, name });
}
