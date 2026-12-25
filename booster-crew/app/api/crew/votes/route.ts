import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession, scopedApprovedMember, str } from "@/lib/api";
import { isCrewAdmin, isPlatformAdmin } from "@/lib/auth";
import { parseCrewVoteInput } from "@/lib/crew-votes";
import { loadCrewVotes } from "@/lib/crew-votes-server";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 크루방 투표 목록 · 만들기 (해당 크루 승인 크루원만)
 *  · GET  /api/crew/votes?crewId=...
 *      → { votes: CrewVoteItem[] } (선택지별 득표·투표자·내 선택 포함)
 *  · POST /api/crew/votes  { crewId, title, description?, options: string[], allowMultiple?, closesAt? }
 *      → 투표 + 선택지 저장 후 { vote, votes } 반환
 */
export async function GET(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const url = new URL(request.url);
  const crewId = (url.searchParams.get("crewId") ?? "").trim();
  const member = scopedApprovedMember(auth.session, crewId);
  if (!member) return jsonError("이 크루의 크루원만 투표를 볼 수 있습니다.", 403);
  const votes = await loadCrewVotes(crewId, member.id, {
    isCrewAdmin: isCrewAdmin(member) || isPlatformAdmin(member),
  });
  return jsonOk({ votes });
}

export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const crewId = str(body.crewId);
  const member = scopedApprovedMember(auth.session, crewId);
  if (!member) return jsonError("이 크루의 크루원만 투표를 만들 수 있습니다.", 403);

  const parsed = parseCrewVoteInput(body);
  if (!parsed.ok) return jsonError(parsed.error, 400);
  const input = parsed.value;

  const db = getDb();
  const { data: voteData, error: voteErr } = await db
    .from("crew_votes")
    .insert({
      crew_id: crewId,
      created_by: member.id,
      title: input.title,
      description: input.description,
      allow_multiple: input.allowMultiple,
      closes_at: input.closesAt,
    })
    .select("id")
    .maybeSingle();
  if (voteErr || !voteData) {
    console.error("[crew/votes] insert vote", voteErr?.message);
    return jsonError("투표를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }
  const voteId = (voteData as { id: string }).id;

  const optionRows = input.options.map((label, index) => ({
    vote_id: voteId,
    label,
    position: index,
  }));
  const { error: optionErr } = await db.from("crew_vote_options").insert(optionRows);
  if (optionErr) {
    console.error("[crew/votes] insert options", optionErr.message);
    // 선택지 저장 실패 시 빈 투표가 남지 않게 정리
    await db.from("crew_votes").delete().eq("id", voteId).eq("crew_id", crewId);
    return jsonError("투표 선택지를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }

  const votes = await loadCrewVotes(crewId, member.id, {
    isCrewAdmin: isCrewAdmin(member) || isPlatformAdmin(member),
  });
  revalidatePath(`/crews/${crewId}/votes`);
  return jsonOk({ vote: votes.find((v) => v.id === voteId) ?? null, votes });
}
