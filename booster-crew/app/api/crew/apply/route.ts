import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isApprovedMember } from "@/lib/auth";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 로그인한 크루원이 다른 크루 코드로 추가 가입 신청 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member, crew } = auth.session;

  if (!isApprovedMember(member)) {
    return jsonError("현재 크루 가입 승인이 끝난 뒤에 다른 크루에 신청할 수 있어요.");
  }
  if (member.crew_role === "owner") {
    return jsonError("크루장은 크루장을 위임한 뒤 다른 크루에 신청할 수 있어요.", 403);
  }

  const body = await readJsonBody(request);
  const code = str(body.code).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const crewId = str(body.crewId);
  if (!code && !crewId) return jsonError("가입 신청할 크루를 확인해 주세요.");
  const message = str(body.message).slice(0, 200) || null;

  const db = getDb();
  const { data: targetCrew } = code
    ? await db.from("crews").select("id, name, invite_code").eq("invite_code", code).maybeSingle()
    : await db.from("crews").select("id, name, invite_code").eq("id", crewId).maybeSingle();
  if (!targetCrew) return jsonError(code ? "크루 코드가 맞지 않습니다." : "크루를 찾을 수 없습니다.", 404);
  const target = targetCrew as { id: string; name: string; invite_code: string };
  if (crew && target.id === crew.id) return jsonError("이미 이 크루에 속해 있어요.");

  const { data: existing } = await db
    .from("crew_join_applications")
    .select("id")
    .eq("crew_id", target.id)
    .eq("member_id", member.id)
    .eq("status", "pending")
    .maybeSingle();
  if (existing) return jsonError("이미 승인 대기 중인 신청이 있어요.", 409);

  const { error } = await db.from("crew_join_applications").insert({
    crew_id: target.id,
    member_id: member.id,
    message,
  });
  if (error) {
    if (error.code === "23505") return jsonError("이미 승인 대기 중인 신청이 있어요.", 409);
    return jsonError(error.message, 500);
  }
  return jsonOk({ applied: true, crew: { id: target.id, name: target.name } });
}
