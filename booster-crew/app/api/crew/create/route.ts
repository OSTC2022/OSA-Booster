import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { validateCustomCrewCode } from "@/lib/crew-code";
import { getBetaInstantCrewApproval } from "@/lib/platform-settings";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeInviteCode(len: number): string {
  let out = "";
  for (let i = 0; i < len; i += 1) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

/** 로그인한 무소속(또는 일반) 회원이 새 크루를 개설 — 개설자는 곧바로 크루장(owner) */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  if (member.crew_id && (member.join_status ?? "approved") === "approved") {
    return jsonError("이미 크루에 소속되어 있어요. 새 크루를 만들려면 먼저 현재 크루를 나가 주세요.");
  }
  if (member.crew_id && member.join_status === "pending") {
    return jsonError("승인 대기 중에는 새 크루를 만들 수 없어요. 먼저 가입 신청을 취소해 주세요.");
  }

  const body = await readJsonBody(request);
  const name = str(body.name);
  if (name.length < 2 || name.length > 30) return jsonError("크루 이름을 2~30자로 입력해 주세요.");
  const region = str(body.region) || "경기도";
  const regionCity = str(body.regionCity) || null;
  const color = /^#[0-9a-fA-F]{6}$/.test(str(body.color)) ? str(body.color) : "#2563eb";

  const db = getDb();
  // 크루 코드 — 선택 입력(영문·숫자 6~8자) · 비우면 무작위 6자리 자동 발급
  const customCodeResult = validateCustomCrewCode(body.crewCode);
  if (!customCodeResult.ok) return jsonError(customCodeResult.error);
  let inviteCode: string;
  if (customCodeResult.code) {
    const { data: clash } = await db.from("crews").select("id").eq("invite_code", customCodeResult.code).maybeSingle();
    if (clash) return jsonError("이미 사용 중인 크루 코드입니다. 다른 코드를 입력해 주세요.", 409);
    inviteCode = customCodeResult.code;
  } else {
    inviteCode = makeInviteCode(6);
    let found = false;
    for (let i = 0; i < 12; i += 1) {
      const { data: clash } = await db.from("crews").select("id").eq("invite_code", inviteCode).maybeSingle();
      if (!clash) {
        found = true;
        break;
      }
      inviteCode = makeInviteCode(i >= 8 ? 8 : 6);
    }
    if (!found) return jsonError("크루 코드를 발급하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }

  // 베타 모드 ON → 개설 즉시 정식 승인 / OFF → 첫 신청자 포함 10명 도달까지 pending
  const betaInstant = await getBetaInstantCrewApproval();
  const { data: crewData, error: crewError } = await db
    .from("crews")
    .insert({
      name,
      tagline: null,
      color,
      region,
      region_city: regionCity,
      main_spot: null,
      description: null,
      regular_run_info: null,
      invite_code: inviteCode,
      plan: "basic",
      subscription_status: "active",
      trial_ends_at: null,
      approval_status: betaInstant ? "approved" : "pending",
    })
    .select("*")
    .single();
  if (crewError || !crewData) {
    if (crewError?.code === "23505") return jsonError("이미 사용 중인 크루 코드입니다. 다른 코드를 입력해 주세요.", 409);
    return jsonError(crewError?.message ?? "크루 개설에 실패했습니다.", 500);
  }
  const crew = crewData as CrewRow;

  const { error: memberError } = await db
    .from("crew_members")
    .update({ crew_id: crew.id, crew_role: "owner", join_status: "approved", team_id: null, updated_at: new Date().toISOString() })
    .eq("id", member.id);
  if (memberError) {
    await db.from("crews").delete().eq("id", crew.id);
    return jsonError(memberError.message, 500);
  }
  await db.from("crews").update({ owner_member_id: member.id }).eq("id", crew.id);
  await db.from("crew_subscription_events").insert({
    crew_id: crew.id,
    event_type: "created_trial",
    plan: "basic",
    note: betaInstant
      ? "베이직(무료) 플랜으로 크루 개설 · 베타 테스트 기간 개설 즉시 정식 승인"
      : "베이직(무료) 플랜으로 크루 개설 · 첫 신청자 포함 10명 도달 시 자동 승인",
  });
  return jsonOk({ crew: { id: crew.id, name: crew.name, inviteCode: crew.invite_code }, redirect: "/crew?created=1" });
}
