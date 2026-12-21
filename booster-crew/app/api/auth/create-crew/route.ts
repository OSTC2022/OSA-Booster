import { randomInt } from "crypto";

import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { CREW_REGIONS } from "@/lib/card-styles";
import { isValidPhone, normalizePhone } from "@/lib/format";
import { CREW_PLANS, PLAN_TRIAL_DAYS, getPlan } from "@/lib/plans";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeInviteCode(length = 6): string {
  let out = "";
  for (let i = 0; i < length; i += 1) out += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  return out;
}

/** 새 크루 개설 — 개설자가 크루장(owner), 14일 무료 체험 트라이얼로 시작 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  const name = str(body.name);
  const phone = normalizePhone(str(body.phone));
  const crewName = str(body.crewName);
  const tagline = str(body.tagline).slice(0, 80);
  const color = /^#[0-9a-fA-F]{6}$/.test(str(body.color)) ? str(body.color) : "#ff6a2a";
  const planId = str(body.plan) || "basic";
  const desiredCode = str(body.inviteCode).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const regionRaw = str(body.region);
  const region = (CREW_REGIONS as readonly string[]).includes(regionRaw) ? regionRaw : "기타";
  const description = str(body.description).slice(0, 500) || null;
  const regularRunInfo = str(body.regularRunInfo).slice(0, 120) || null;

  if (name.length < 2) return jsonError("이름을 2자 이상 입력해 주세요.");
  if (!isValidPhone(phone)) return jsonError("전화번호를 정확히 입력해 주세요.");
  if (crewName.length < 2) return jsonError("크루 이름을 2자 이상 입력해 주세요.");
  if (!CREW_PLANS.some((p) => p.id === planId)) return jsonError("요금제를 선택해 주세요.");
  if (desiredCode && !/^[A-Z0-9]{4,8}$/.test(desiredCode)) {
    return jsonError("크루 코드는 영문 대문자와 숫자 4~8자로 정해 주세요.");
  }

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

  // 크루 코드 — 크루장이 원하는 코드를 입력했으면 사용, 아니면 고유 코드 자동 발급
  let inviteCode: string;
  if (desiredCode) {
    const { data: clash } = await db.from("crews").select("id").eq("invite_code", desiredCode).maybeSingle();
    if (clash) {
      return jsonError("이미 사용 중인 크루 코드입니다. 다른 코드를 입력해 주세요.", 409);
    }
    inviteCode = desiredCode;
  } else {
    inviteCode = makeInviteCode();
    for (let i = 0; i < 6; i += 1) {
      const { data: clash } = await db
        .from("crews")
        .select("id")
        .eq("invite_code", inviteCode)
        .maybeSingle();
      if (!clash) break;
      inviteCode = makeInviteCode();
    }
  }

  const now = new Date();
  const trialEndsAt = new Date(now.getTime() + PLAN_TRIAL_DAYS * 86_400_000).toISOString();

  const { data: crewData, error: crewError } = await db
    .from("crews")
    .insert({
      name: crewName,
      tagline: tagline || null,
      color,
      region,
      description,
      regular_run_info: regularRunInfo,
      invite_code: inviteCode,
      plan: planId,
      subscription_status: "trialing",
      trial_ends_at: trialEndsAt,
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

  const token = createSessionToken();
  const { data: memberData, error: memberError } = await db
    .from("crew_members")
    .insert({
      crew_id: crew.id,
      name,
      phone,
      crew_role: "owner",
      session_token: token,
    })
    .select("id")
    .single();
  if (memberError || !memberData) {
    await db.from("crews").delete().eq("id", crew.id);
    return jsonError(memberError?.message ?? "크루 개설에 실패했습니다.", 500);
  }

  await db.from("crew_subscription_events").insert({
    crew_id: crew.id,
    event_type: "created_trial",
    plan: planId,
    note: `${getPlan(planId).name} 플랜 · ${PLAN_TRIAL_DAYS}일 무료 체험 시작`,
  });

  const response = jsonOk({
    crew: { id: crew.id, name: crew.name, inviteCode: crew.invite_code },
    member: { id: memberData.id, name },
    redirect: "/crew?created=1",
  });
  setSessionCookie(response, token);
  return response;
}
