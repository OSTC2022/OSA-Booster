import { after } from "next/server";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isApprovedMember } from "@/lib/auth";
import { countMemberCrews, getCrewMembership, MAX_CREWS_ERROR, MAX_CREWS_PER_MEMBER } from "@/lib/crew-memberships";
import { notifyCrewJoinRequest } from "@/lib/social";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 로그인한 크루원이 다른 크루 코드로 추가 가입 신청 — 한 회원당 승인+대기 합계 최대 2개 크루 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  // 승인 대기 중인 계정(크루 코드로 새로 신청한 pending 계정)은 기존 승인 흐름을 먼저 끝내야 한다
  if (!isApprovedMember(member)) {
    return jsonError("현재 크루 가입 승인이 끝난 뒤에 다른 크루에 신청할 수 있어요.");
  }

  const body = await readJsonBody(request);
  const code = str(body.code).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const crewId = str(body.crewId);
  if (!code && !crewId) return jsonError("가입 신청할 크루를 확인해 주세요.");
  const message = str(body.message).slice(0, 200) || null;

  const db = getDb();
  const { data: targetCrew } = code
    ? await db.from("crews").select("id, name, invite_code, is_recruiting").eq("invite_code", code).maybeSingle()
    : await db.from("crews").select("id, name, invite_code, is_recruiting").eq("id", crewId).maybeSingle();
  if (!targetCrew) return jsonError(code ? "크루 코드가 맞지 않습니다." : "크루를 찾을 수 없습니다.", 404);
  const target = targetCrew as { id: string; name: string; invite_code: string; is_recruiting?: boolean | null };
  // 크루원 모집 마감(is_recruiting=false) 크루는 신규 가입 신청을 서버에서 차단
  if (target.is_recruiting === false) {
    return jsonError("현재 신규 크루원을 모집하지 않는 크루입니다.", 403);
  }

  const alreadyMembership = await getCrewMembership(member.id, target.id);
  if (alreadyMembership) return jsonError("이미 이 크루에 속해 있어요.");

  const { data: existing } = await db
    .from("crew_join_applications")
    .select("id")
    .eq("crew_id", target.id)
    .eq("member_id", member.id)
    .eq("status", "pending")
    .maybeSingle();
  if (existing) return jsonError("이미 승인 대기 중인 신청이 있어요.", 409);

  // 가입 제한 — 한 회원당 승인+대기 합계 최대 2개 크루
  const crewCount = await countMemberCrews(member.id);
  if (crewCount >= MAX_CREWS_PER_MEMBER) {
    return jsonError(MAX_CREWS_ERROR, 409);
  }

  const { error } = await db.from("crew_join_applications").insert({
    crew_id: target.id,
    member_id: member.id,
    message,
  });
  if (error) {
    if (error.code === "23505") return jsonError("이미 승인 대기 중인 신청이 있어요.", 409);
    return jsonError(error.message, 500);
  }
  // 크루장·운영진 우측 상단 🔔 알림 — "OO님이 '크루명' 가입을 신청했습니다." (join 카테고리 · 인앱+웹 푸시)
  after(async () => {
    await notifyCrewJoinRequest({
      crewId: target.id,
      crewName: target.name,
      actorMemberId: member.id,
      actorName: member.name,
    });
  });
  return jsonOk({ applied: true, crew: { id: target.id, name: target.name } });
}
