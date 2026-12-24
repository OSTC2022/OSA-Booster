import { after } from "next/server";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { validateCustomCrewCode } from "@/lib/crew-code";
import {
  addCrewMembership,
  countMemberCrews,
  MAX_CREWS_ERROR,
  MAX_CREWS_PER_MEMBER,
} from "@/lib/crew-memberships";
import { getBetaInstantCrewApproval } from "@/lib/platform-settings";
import { notifyCrewApprovalRequest } from "@/lib/social";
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

  if (auth.session.memberships.some((m) => (m.joinStatus ?? "approved") === "pending")) {
    return jsonError("승인 대기 중에는 새 크루를 만들 수 없어요. 먼저 가입 신청을 취소해 주세요.");
  }
  // 가입 제한 — 한 회원당 승인+대기 합계 최대 2개 크루 (새 크루 개설도 1개 크루 소속으로 포함)
  const crewCount = await countMemberCrews(member.id);
  if (crewCount >= MAX_CREWS_PER_MEMBER) {
    return jsonError(MAX_CREWS_ERROR, 409);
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

  // 개설자는 새 크루의 크루장(owner) — crew_memberships 에 소속 추가 (이미 다른 크루가 있으면 2번째 소속으로)
  const added = await addCrewMembership({
    memberId: member.id,
    crewId: crew.id,
    role: "owner",
    joinStatus: "approved",
  });
  if (!added.ok) {
    await db.from("crews").delete().eq("id", crew.id);
    return jsonError(added.error, added.limitReached ? 409 : 500);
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
  // 개설 승인 대기(pending) 크루 → 플랫폼 총관리자에게 승인 요청 알림 (join 카테고리 · 인앱+웹 푸시)
  if ((crew.approval_status ?? "approved") === "pending") {
    after(async () => {
      await notifyCrewApprovalRequest({
        crewId: crew.id,
        crewName: crew.name,
        actorMemberId: member.id,
        actorName: member.name,
      });
    });
  }
  return jsonOk({ crew: { id: crew.id, name: crew.name, inviteCode: crew.invite_code }, redirect: "/crew?created=1" });
}
