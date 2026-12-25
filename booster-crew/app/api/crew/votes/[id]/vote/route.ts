import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession, scopedApprovedMember, str } from "@/lib/api";
import { isCrewAdmin, isPlatformAdmin } from "@/lib/auth";
import { isCrewVoteClosed } from "@/lib/crew-votes";
import { loadCrewVotes } from "@/lib/crew-votes-server";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

type VoteRow = {
  id: string;
  crew_id: string;
  allow_multiple: boolean;
  closes_at: string | null;
  closed_at: string | null;
};

/**
 * 크루방 투표하기 — 해당 크루 승인 크루원 누구나 · 마감 전이면 다시 투표(선택 변경) 가능
 *  · POST /api/crew/votes/{id}/vote  { crewId, optionIds: string[] }
 *      - 단일 선택 투표: optionIds 1개만 (기존 선택은 새 선택으로 교체)
 *      - 복수 선택 투표: 1~선택지 수 만큼 (보낸 목록으로 내 선택 전체 교체)
 *      - 마감된 투표 · 다른 크루 투표 선택지 · 빈 선택은 거부
 *      → 최신 { votes } 반환
 */
export async function POST(request: Request, { params }: RouteContext) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { id } = await params;
  const body = await readJsonBody(request);
  const crewId = str(body.crewId);
  const member = scopedApprovedMember(auth.session, crewId);
  if (!member) return jsonError("이 크루의 크루원만 투표할 수 있습니다.", 403);

  const db = getDb();
  const { data: voteData, error: voteErr } = await db
    .from("crew_votes")
    .select("id, crew_id, allow_multiple, closes_at, closed_at")
    .eq("id", id)
    .eq("crew_id", crewId)
    .maybeSingle();
  if (voteErr) {
    console.error("[crew/votes/vote] vote lookup", voteErr.message);
    return jsonError("투표를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }
  const vote = voteData as VoteRow | null;
  if (!vote) return jsonError("투표를 찾을 수 없습니다.", 404);
  if (isCrewVoteClosed(vote)) {
    return jsonError("마감된 투표예요. 결과만 확인할 수 있어요.", 400);
  }

  const rawIds = Array.isArray(body.optionIds) ? body.optionIds : [];
  const optionIds: string[] = [];
  for (const value of rawIds) {
    const optionId = typeof value === "string" ? value.trim() : "";
    if (optionId && !optionIds.includes(optionId)) optionIds.push(optionId);
  }
  if (optionIds.length === 0) return jsonError("선택지를 선택해 주세요.", 400);
  if (!vote.allow_multiple && optionIds.length > 1) {
    return jsonError("이 투표는 하나만 선택할 수 있어요.", 400);
  }

  const { data: optionRows, error: optErr } = await db
    .from("crew_vote_options")
    .select("id")
    .eq("vote_id", vote.id);
  if (optErr) {
    console.error("[crew/votes/vote] options", optErr.message);
    return jsonError("투표 선택지를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }
  const validIds = new Set(((optionRows ?? []) as { id: string }[]).map((o) => o.id));
  if (optionIds.some((optionId) => !validIds.has(optionId))) {
    return jsonError("이 투표의 선택지가 아닙니다.", 400);
  }

  // 내 기존 선택을 지우고 보낸 선택으로 교체
  const { error: delErr } = await db
    .from("crew_vote_responses")
    .delete()
    .eq("vote_id", vote.id)
    .eq("member_id", member.id);
  if (delErr) {
    console.error("[crew/votes/vote] delete previous", delErr.message);
    return jsonError("투표를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }
  const { error: insErr } = await db.from("crew_vote_responses").insert(
    optionIds.map((optionId) => ({
      vote_id: vote.id,
      option_id: optionId,
      member_id: member.id,
    })),
  );
  if (insErr) {
    console.error("[crew/votes/vote] insert", insErr.message);
    return jsonError("투표를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }
  await db.from("crew_votes").update({ updated_at: new Date().toISOString() }).eq("id", vote.id);

  const votes = await loadCrewVotes(crewId, member.id, {
    isCrewAdmin: isCrewAdmin(member) || isPlatformAdmin(member),
  });
  revalidatePath(`/crews/${crewId}/votes`);
  return jsonOk({ votes });
}
