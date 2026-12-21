import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { isValidPhone, normalizePhone } from "@/lib/format";
import { CREW_APPROVAL_THRESHOLD } from "@/lib/plans";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow, CrewRow, CrewTeamRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** (레거시) 크루 코드로 크루 합류 (신규 크루원) — 합류 직후 해당 크루방으로 이동. 정원 제한 없음 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  const name = str(body.name);
  const phone = normalizePhone(str(body.phone));
  const inviteCode = str(body.inviteCode).toUpperCase();
  const teamId = str(body.teamId) || null;

  if (name.length < 2) return jsonError("이름을 2자 이상 입력해 주세요.");
  if (!isValidPhone(phone)) return jsonError("전화번호를 정확히 입력해 주세요.");
  if (!inviteCode) return jsonError("크루 코드를 입력해 주세요.");

  const db = getDb();
  const { data: existing } = await db
    .from("crew_members")
    .select("id")
    .eq("name", name)
    .eq("phone", phone)
    .maybeSingle();
  if (existing) {
    return jsonError("이미 가입된 이름·전화번호입니다. 로그인으로 들어와 주세요.", 409);
  }

  const { data: crewData } = await db
    .from("crews")
    .select("*")
    .eq("invite_code", inviteCode)
    .maybeSingle();
  if (!crewData) return jsonError("크루 코드가 맞지 않습니다.", 404);
  const crew = crewData as CrewRow;

  let validTeamId: string | null = null;
  if (teamId) {
    const { data: team } = await db
      .from("crew_teams")
      .select("*")
      .eq("id", teamId)
      .eq("crew_id", crew.id)
      .maybeSingle();
    if (team) validTeamId = (team as CrewTeamRow).id;
  }

  const token = createSessionToken();
  const now = new Date().toISOString();
  const { data: created, error } = await db
    .from("crew_members")
    .insert({
      crew_id: crew.id,
      name,
      phone,
      team_id: validTeamId,
      crew_role: "member",
      session_token: token,
      updated_at: now,
    })
    .select("*")
    .single();
  if (error || !created) {
    return jsonError(error?.message ?? "크루 합류에 실패했습니다.", 500);
  }

  // 개설 승인 게이트 — 첫 신청자 포함 10명 도달 시 자동 승인
  let approvedNow = false;
  if (crew.approval_status === "pending") {
    const { count } = await db
      .from("crew_members")
      .select("id", { count: "exact", head: true })
      .eq("crew_id", crew.id);
    if ((count ?? 0) >= CREW_APPROVAL_THRESHOLD) {
      const { error: approveError } = await db
        .from("crews")
        .update({ approval_status: "approved", updated_at: new Date().toISOString() })
        .eq("id", crew.id)
        .eq("approval_status", "pending");
      if (!approveError) {
        approvedNow = true;
        await db.from("crew_subscription_events").insert({
          crew_id: crew.id,
          event_type: "status_changed",
          plan: crew.plan,
          note: `크루원 ${count}명 도달 — 개설 자동 승인`,
        });
      }
    }
  }

  const response = jsonOk({
    member: { id: (created as CrewMemberRow).id, name },
    crew: { id: crew.id, name: crew.name },
    approvedNow,
    redirect: approvedNow ? `/crews/${crew.id}/room?welcome=1` : `/crews/${crew.id}/room?welcome=1`,
  });
  setSessionCookie(response, token);
  return response;
}
