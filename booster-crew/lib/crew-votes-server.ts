/**
 * 크루원(CrewOne) — 크루방 투표 서버 로더
 *  · loadCrewVotes(crewId, viewerId, { isCrewAdmin }) : 투표 목록 + 선택지별 득표·투표자 + 내 선택
 *  · 모든 테이블은 RLS 전면 차단 → 서버(service role)에서만 읽는다
 */
import { getMembersByCrew } from "@/lib/data";
import { isCrewVoteClosed, type CrewVoteItem, type CrewVoteOptionItem, type CrewVoteVoter } from "@/lib/crew-votes";
import { getDb } from "@/lib/supabase";

type VoteRow = {
  id: string;
  crew_id: string;
  created_by: string | null;
  title: string;
  description: string | null;
  allow_multiple: boolean;
  closes_at: string | null;
  closed_at: string | null;
  created_at: string;
};

type OptionRow = {
  id: string;
  vote_id: string;
  label: string;
  position: number;
};

type ResponseRow = {
  vote_id: string;
  option_id: string;
  member_id: string;
};

export async function loadCrewVotes(
  crewId: string,
  viewerId: string,
  opts?: { isCrewAdmin?: boolean },
): Promise<CrewVoteItem[]> {
  const db = getDb();
  const { data: voteData, error: voteErr } = await db
    .from("crew_votes")
    .select("*")
    .eq("crew_id", crewId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (voteErr) {
    console.error("[crew-votes] votes", voteErr.message);
    return [];
  }
  const votes = (voteData ?? []) as VoteRow[];
  if (votes.length === 0) return [];
  const voteIds = votes.map((v) => v.id);

  const [optionsRes, responsesRes, members] = await Promise.all([
    db
      .from("crew_vote_options")
      .select("id, vote_id, label, position")
      .in("vote_id", voteIds)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true }),
    db.from("crew_vote_responses").select("vote_id, option_id, member_id").in("vote_id", voteIds),
    getMembersByCrew(crewId).catch(() => []),
  ]);
  if (optionsRes.error) console.error("[crew-votes] options", optionsRes.error.message);
  if (responsesRes.error) console.error("[crew-votes] responses", responsesRes.error.message);

  const optionRows = (optionsRes.data ?? []) as OptionRow[];
  const responseRows = (responsesRes.data ?? []) as ResponseRow[];

  const voterById = new Map<string, CrewVoteVoter>();
  for (const m of members) {
    voterById.set(m.id, { id: m.id, name: m.name, avatarUrl: m.avatar_url ?? null });
  }
  const nameOf = (memberId: string): CrewVoteVoter =>
    voterById.get(memberId) ?? { id: memberId, name: "크루원", avatarUrl: null };

  const optionsByVote = new Map<string, OptionRow[]>();
  for (const row of optionRows) {
    const list = optionsByVote.get(row.vote_id) ?? [];
    list.push(row);
    optionsByVote.set(row.vote_id, list);
  }

  const responsesByVote = new Map<string, ResponseRow[]>();
  for (const row of responseRows) {
    const list = responsesByVote.get(row.vote_id) ?? [];
    list.push(row);
    responsesByVote.set(row.vote_id, list);
  }

  const nowMs = Date.now();
  return votes.map((vote) => {
    const rows = optionsByVote.get(vote.id) ?? [];
    const responses = responsesByVote.get(vote.id) ?? [];
    const totalVotersSet = new Set(responses.map((r) => r.member_id));
    const totalVoters = totalVotersSet.size;
    const myOptionIds: string[] = [];

    const options: CrewVoteOptionItem[] = rows.map((opt) => {
      const optResponses = responses.filter((r) => r.option_id === opt.id);
      const voters = optResponses.map((r) => nameOf(r.member_id));
      const votedByMe = optResponses.some((r) => r.member_id === viewerId);
      if (votedByMe) myOptionIds.push(opt.id);
      const count = optResponses.length;
      const percent = totalVoters > 0 ? Math.round((count / totalVoters) * 100) : 0;
      return {
        id: opt.id,
        label: opt.label,
        position: opt.position,
        count,
        percent,
        voters,
        votedByMe,
      };
    });

    const isClosed = isCrewVoteClosed(vote, nowMs);
    const closedReason: CrewVoteItem["closedReason"] = vote.closed_at
      ? "manual"
      : isClosed
        ? "deadline"
        : null;

    return {
      id: vote.id,
      crewId: vote.crew_id,
      title: vote.title,
      description: (vote.description ?? "").trim() || null,
      allowMultiple: vote.allow_multiple === true,
      closesAt: vote.closes_at,
      closedAt: vote.closed_at,
      createdAt: vote.created_at,
      createdBy: vote.created_by,
      createdByName: vote.created_by ? nameOf(vote.created_by).name : null,
      isClosed,
      closedReason,
      options,
      totalVoters,
      totalResponses: responses.length,
      myOptionIds,
      myVoted: myOptionIds.length > 0,
      canManage: viewerId === vote.created_by || opts?.isCrewAdmin === true,
    };
  });
}
