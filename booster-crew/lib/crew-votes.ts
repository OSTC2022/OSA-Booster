/**
 * 크루원(CrewOne) — 크루방 투표 공용 타입·검증 (클라이언트·서버 공용)
 *  · crew_votes(질문·복수선택·마감) + crew_vote_options(선택지 2~10개) + crew_vote_responses(응답)
 *  · 055 migration · 쓰기/조회는 서버 API(/api/crew/votes ...)에서 해당 크루 승인 크루원 검증 후 수행
 */
import { formatKstDateTime } from "@/lib/kst";

export const CREW_VOTE_TITLE_MAX = 120;
export const CREW_VOTE_DESCRIPTION_MAX = 300;
export const CREW_VOTE_OPTION_LABEL_MAX = 80;
export const CREW_VOTE_OPTION_MIN = 2;
export const CREW_VOTE_OPTION_MAX = 10;

export type CrewVoteVoter = {
  id: string;
  name: string;
  avatarUrl: string | null;
};

export type CrewVoteOptionItem = {
  id: string;
  label: string;
  position: number;
  count: number;
  /** 득표율 0~100 (반올림) */
  percent: number;
  voters: CrewVoteVoter[];
  votedByMe: boolean;
};

export type CrewVoteItem = {
  id: string;
  crewId: string;
  title: string;
  description: string | null;
  allowMultiple: boolean;
  /** 마감 시각(선택 · ISO) — 지나면 자동 마감 */
  closesAt: string | null;
  /** 수동 마감 시각(ISO) */
  closedAt: string | null;
  createdAt: string;
  createdBy: string | null;
  createdByName: string | null;
  isClosed: boolean;
  closedReason: "manual" | "deadline" | null;
  options: CrewVoteOptionItem[];
  /** 참여한 크루원 수(중복 선택이어도 1명 = 1명) */
  totalVoters: number;
  totalResponses: number;
  myOptionIds: string[];
  myVoted: boolean;
  /** 작성자 본인 또는 크루장·운영진·플랫폼 관리자 — 마감/다시 열기/삭제 가능 */
  canManage: boolean;
};

/** 마감 여부 — 수동 마감(closed_at) 또는 마감 시각(closes_at) 경과 */
export function isCrewVoteClosed(
  vote: { closed_at?: string | null; closes_at?: string | null },
  nowMs: number = Date.now(),
): boolean {
  if (vote.closed_at) return true;
  if (vote.closes_at) {
    const t = new Date(vote.closes_at).getTime();
    if (Number.isFinite(t) && t <= nowMs) return true;
  }
  return false;
}

/** 마감 시각 표시 — "2026.12.31 21:00" */
export function formatVoteDeadline(iso: string | null | undefined): string {
  return formatKstDateTime(iso ?? null);
}

export type CrewVoteInputValue = {
  title: string;
  description: string | null;
  options: string[];
  allowMultiple: boolean;
  closesAt: string | null;
};

/** 투표 만들기 요청 검증 — 질문 1~120자 · 선택지 2~10개(중복 불가) · 마감 시각(선택, 미래) */
export function parseCrewVoteInput(
  body: Record<string, unknown>,
): { ok: true; value: CrewVoteInputValue } | { ok: false; error: string } {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) return { ok: false, error: "투표 질문을 입력해 주세요." };
  if (title.length > CREW_VOTE_TITLE_MAX) {
    return { ok: false, error: `질문은 ${CREW_VOTE_TITLE_MAX}자 이내로 입력해 주세요.` };
  }
  const descriptionRaw = typeof body.description === "string" ? body.description.trim() : "";
  if (descriptionRaw.length > CREW_VOTE_DESCRIPTION_MAX) {
    return { ok: false, error: `설명은 ${CREW_VOTE_DESCRIPTION_MAX}자 이내로 입력해 주세요.` };
  }
  const rawOptions = Array.isArray(body.options) ? body.options : [];
  const options: string[] = [];
  for (const item of rawOptions) {
    const label = typeof item === "string" ? item.trim() : "";
    if (!label) continue;
    if (label.length > CREW_VOTE_OPTION_LABEL_MAX) {
      return { ok: false, error: `선택지는 ${CREW_VOTE_OPTION_LABEL_MAX}자 이내로 입력해 주세요.` };
    }
    if (options.includes(label)) {
      return { ok: false, error: "같은 선택지는 두 번 넣을 수 없어요." };
    }
    options.push(label);
  }
  if (options.length < CREW_VOTE_OPTION_MIN) {
    return { ok: false, error: `선택지를 ${CREW_VOTE_OPTION_MIN}개 이상 입력해 주세요.` };
  }
  if (options.length > CREW_VOTE_OPTION_MAX) {
    return { ok: false, error: `선택지는 최대 ${CREW_VOTE_OPTION_MAX}개까지 넣을 수 있어요.` };
  }
  const allowMultiple = body.allowMultiple === true;
  let closesAt: string | null = null;
  const rawCloses = typeof body.closesAt === "string" ? body.closesAt.trim() : "";
  if (rawCloses) {
    const d = new Date(rawCloses);
    if (Number.isNaN(d.getTime())) return { ok: false, error: "마감 시각을 올바르게 입력해 주세요." };
    if (d.getTime() <= Date.now()) return { ok: false, error: "마감 시각은 지금보다 이후로 정해 주세요." };
    closesAt = d.toISOString();
  }
  return {
    ok: true,
    value: { title, description: descriptionRaw || null, options, allowMultiple, closesAt },
  };
}
