import { randomInt } from "crypto";
import { after } from "next/server";

import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { validateCustomCrewCode } from "@/lib/crew-code";
import { issueSession, setSessionCookie } from "@/lib/auth";
import { isValidPhone, normalizePhone } from "@/lib/format";
import { inviteSlugFromCookieHeader } from "@/lib/invite-links";
import { recordInviteSignup } from "@/lib/invite-links-server";
import { getBetaInstantCrewApproval } from "@/lib/platform-settings";
import { CREW_APPROVAL_THRESHOLD } from "@/lib/plans";
import { enforceRateLimit } from "@/lib/rate-limit";
import { isValidProvince, isValidProvinceCity } from "@/lib/regions";
import { notifyCrewApprovalRequest } from "@/lib/social";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 영문 대문자 + 숫자 6자리 — 혼동되는 O/0, I/1 제외 */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeInviteCode(length = 6): string {
  let out = "";
  for (let i = 0; i < length; i += 1) out += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  return out;
}

/**
 * (레거시) 새 크루 개설 — 개설자가 크루장(owner).
 *  · 요금제는 베이직(무료) 고정, 크루 코드는 서버가 무작위 자동 발급
 *  · 베타 테스트 기간에는 개설 즉시 정식 승인('approved') — 개설자는 크루장(owner)·approved
 */
export async function POST(request: Request) {
  // 인증 민감 API — IP당 5회/분
  const limited = await enforceRateLimit(request, "auth:create-crew");
  if (limited) return limited;
  const body = await readJsonBody(request);
  const name = str(body.name);
  const phone = normalizePhone(str(body.phone));
  const crewName = str(body.crewName);
  const color = /^#[0-9a-fA-F]{6}$/.test(str(body.color)) ? str(body.color) : "#2563eb";
  const region = str(body.region);
  const regionCity = str(body.regionCity);
  const mainSpot = str(body.mainSpot).slice(0, 60) || null;
  const descriptionRaw = str(body.description);
  const regularRunInfo = str(body.regularRunInfo).slice(0, 120) || null;

  if (name.length < 2) return jsonError("이름을 2자 이상 입력해 주세요.");
  if (!isValidPhone(phone)) return jsonError("전화번호를 정확히 입력해 주세요.");
  if (crewName.length < 2) return jsonError("크루 이름을 2자 이상 입력해 주세요.");
  if (!isValidProvince(region)) return jsonError("활동 지역 시/도를 선택해 주세요.");
  if (!isValidProvinceCity(region, regionCity)) return jsonError("활동 지역 시/군/구를 선택해 주세요.");
  if (descriptionRaw.length > 50) return jsonError("크루 소개는 50자 이내로 입력해 주세요.");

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
    let codeFound = false;
    for (let i = 0; i < 12; i += 1) {
      const { data: clash } = await db.from("crews").select("id").eq("invite_code", inviteCode).maybeSingle();
      if (!clash) {
        codeFound = true;
        break;
      }
      inviteCode = makeInviteCode(i >= 8 ? 8 : 6);
    }
    if (!codeFound) return jsonError("크루 코드를 발급하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }

  const betaInstant = await getBetaInstantCrewApproval();
  const { data: crewData, error: crewError } = await db
    .from("crews")
    .insert({
      name: crewName,
      tagline: null,
      color,
      region,
      region_city: regionCity,
      main_spot: mainSpot,
      description: descriptionRaw || null,
      regular_run_info: regularRunInfo,
      invite_code: inviteCode,
      plan: "basic",
      subscription_status: "active",
      trial_ends_at: null,
      approval_status: betaInstant ? "approved" : "pending",
    })
    .select("*")
    .single();
  if (crewError || !crewData) {
    if (crewError?.code === "23505") {
      return jsonError("이미 사용 중인 크루 코드입니다. 다른 코드를 입력해 주세요.", 409);
    }
    return jsonError(crewError?.message ?? "크루 개설에 실패했습니다.", 500);
  }
  const crew = crewData as CrewRow;

  const { data: memberData, error: memberError } = await db
    .from("crew_members")
    .insert({
      crew_id: crew.id,
      name,
      phone,
      crew_role: "owner",
      join_status: "approved",
    })
    .select("id")
    .single();
  if (memberError || !memberData) {
    await db.from("crews").delete().eq("id", crew.id);
    return jsonError(memberError?.message ?? "크루 개설에 실패했습니다.", 500);
  }

  // 초대 링크(?from=) 유입 회원가입 기록 — best-effort
  await recordInviteSignup(db, memberData.id, inviteSlugFromCookieHeader(request.headers.get("cookie")));

  await db.from("crew_subscription_events").insert({
    crew_id: crew.id,
    event_type: "created_trial",
    plan: "basic",
    note: betaInstant
      ? "베이직(무료) 플랜으로 크루 개설 · 베타 테스트 기간 개설 즉시 정식 승인"
      : `베이직(무료) 플랜으로 크루 개설 · 첫 신청자 포함 ${CREW_APPROVAL_THRESHOLD}명 도달 시 자동 승인`,
  });

  // 개설 승인 대기(pending) 크루 → 플랫폼 총관리자에게 승인 요청 알림 (join 카테고리 · 인앱+웹 푸시)
  if ((crew.approval_status ?? "approved") === "pending") {
    after(async () => {
      await notifyCrewApprovalRequest({
        crewId: crew.id,
        crewName: crew.name,
        actorMemberId: memberData.id,
        actorName: name,
      });
    });
  }

  const response = jsonOk({
    crew: { id: crew.id, name: crew.name, inviteCode: crew.invite_code, approvalStatus: crew.approval_status },
    member: { id: memberData.id, name },
    redirect: "/crew?created=1",
  });
  const token = await issueSession(memberData.id, true);
  setSessionCookie(response, token);
  return response;
}
