import { randomInt } from "crypto";

import {
  isEmailLike,
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  passwordRuleText,
  usernameRuleText,
} from "@/lib/account";
import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { CREW_REGIONS } from "@/lib/card-styles";
import { isValidPhone, normalizePhone } from "@/lib/format";
import { hashPassword } from "@/lib/password";
import { CREW_PLANS, PLAN_TRIAL_DAYS, getPlan } from "@/lib/plans";
import { getDb } from "@/lib/supabase";
import type { CrewRow, CrewTeamRow } from "@/lib/types";

export const dynamic = "force-dynamic";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeInviteCode(length = 6): string {
  let out = "";
  for (let i = 0; i < length; i += 1) out += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  return out;
}

/**
 * 정식 회원가입 — 아이디·비밀번호 계정 생성 + [크루 코드로 합류] 또는 [새 크루 개설].
 * 비밀번호는 scrypt 해시로만 저장하고, 가입 즉시 로그인 쿠키(60일)를 발급한다.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  const username = normalizeUsername(body.username);
  const password = typeof body.password === "string" ? body.password : "";
  const mode = str(body.mode) === "create" ? "create" : "join";
  const name = str(body.name);
  const phone = normalizePhone(str(body.phone));
  const remember = body.remember !== false;

  if (!isValidUsername(username)) return jsonError(usernameRuleText());
  if (!isValidPassword(password)) return jsonError(passwordRuleText());
  if (name.length < 2) return jsonError("이름을 2자 이상 입력해 주세요.");
  if (!isValidPhone(phone)) return jsonError("연락처를 정확히 입력해 주세요.");

  const db = getDb();

  // 아이디 중복 확인 (아이디·이메일 모두 소문자 정규화)
  const { data: takenUsername } = await db
    .from("crew_members")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (takenUsername) return jsonError("이미 사용 중인 아이디입니다. 다른 아이디를 입력해 주세요.", 409);
  if (isEmailLike(username)) {
    const { data: takenEmail } = await db
      .from("crew_members")
      .select("id")
      .eq("email", username)
      .maybeSingle();
    if (takenEmail) return jsonError("이미 가입된 이메일입니다. 다른 아이디를 입력해 주세요.", 409);
  }

  const token = createSessionToken();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);
  const email = isEmailLike(username) ? username : null;

  if (mode === "join") {
    const inviteCode = str(body.inviteCode).toUpperCase().replace(/[^A-Z0-9]/g, "");
    const teamId = str(body.teamId) || null;
    if (!inviteCode) return jsonError("크루 코드를 입력해 주세요.");

    const { data: crewData } = await db
      .from("crews")
      .select("*")
      .eq("invite_code", inviteCode)
      .maybeSingle();
    if (!crewData) return jsonError("크루 코드가 맞지 않습니다.", 404);
    const crew = crewData as CrewRow;

    const plan = getPlan(crew.plan);
    const { count } = await db
      .from("crew_members")
      .select("id", { count: "exact", head: true })
      .eq("crew_id", crew.id);
    if (plan.memberLimit !== null && (count ?? 0) >= plan.memberLimit) {
      return jsonError(`이 크루는 ${plan.name} 플랜 정원(${plan.memberLimit}명)이 가득 찼습니다.`, 409);
    }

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

    const { data: created, error } = await db
      .from("crew_members")
      .insert({
        crew_id: crew.id,
        name,
        phone,
        email,
        username,
        password_hash: passwordHash,
        team_id: validTeamId,
        crew_role: "member",
        session_token: token,
        updated_at: now,
      })
      .select("id")
      .single();
    if (error || !created) {
      if (error?.code === "23505") {
        return jsonError("이미 사용 중인 아이디입니다. 다른 아이디를 입력해 주세요.", 409);
      }
      return jsonError(error?.message ?? "회원가입에 실패했습니다.", 500);
    }

    const response = jsonOk({
      member: { id: created.id, name },
      crew: { id: crew.id, name: crew.name },
      redirect: "/home",
    });
    setSessionCookie(response, token, remember);
    return response;
  }

  // 새 크루 개설
  const crewName = str(body.crewName);
  const tagline = str(body.tagline).slice(0, 80);
  const color = /^#[0-9a-fA-F]{6}$/.test(str(body.color)) ? str(body.color) : "#2563eb";
  const planId = str(body.plan) || "basic";
  const desiredCode = str(body.inviteCode).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const regionRaw = str(body.region);
  const region = (CREW_REGIONS as readonly string[]).includes(regionRaw) ? regionRaw : "기타";

  if (crewName.length < 2) return jsonError("크루 이름을 2자 이상 입력해 주세요.");
  if (!CREW_PLANS.some((p) => p.id === planId)) return jsonError("요금제를 선택해 주세요.");
  if (desiredCode && !/^[A-Z0-9]{4,8}$/.test(desiredCode)) {
    return jsonError("크루 코드는 영문 대문자와 숫자 4~8자로 정해 주세요.");
  }

  let inviteCode: string;
  if (desiredCode) {
    const { data: clash } = await db.from("crews").select("id").eq("invite_code", desiredCode).maybeSingle();
    if (clash) return jsonError("이미 사용 중인 크루 코드입니다. 다른 코드를 입력해 주세요.", 409);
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

  const trialEndsAt = new Date(Date.now() + PLAN_TRIAL_DAYS * 86_400_000).toISOString();
  const { data: crewData, error: crewError } = await db
    .from("crews")
    .insert({
      name: crewName,
      tagline: tagline || null,
      color,
      region,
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

  const { data: created, error: memberError } = await db
    .from("crew_members")
    .insert({
      crew_id: crew.id,
      name,
      phone,
      email,
      username,
      password_hash: passwordHash,
      crew_role: "owner",
      session_token: token,
      updated_at: now,
    })
    .select("id")
    .single();
  if (memberError || !created) {
    await db.from("crews").delete().eq("id", crew.id);
    if (memberError?.code === "23505") {
      return jsonError("이미 사용 중인 아이디입니다. 다른 아이디를 입력해 주세요.", 409);
    }
    return jsonError(memberError?.message ?? "회원가입에 실패했습니다.", 500);
  }

  await db.from("crew_subscription_events").insert({
    crew_id: crew.id,
    event_type: "created_trial",
    plan: planId,
    note: `${getPlan(planId).name} 플랜 · ${PLAN_TRIAL_DAYS}일 무료 체험 시작`,
  });

  const response = jsonOk({
    member: { id: created.id, name },
    crew: { id: crew.id, name: crew.name, inviteCode: crew.invite_code },
    redirect: "/home?welcome=1",
  });
  setSessionCookie(response, token, remember);
  return response;
}
