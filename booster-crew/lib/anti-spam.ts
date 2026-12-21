import { getDb } from "@/lib/supabase";
import type { CrewMemberRow } from "@/lib/types";

/**
 * 게시판(광장 + 크루방) 도배 방지 · 글쓰기 제한
 *  · 글: 최근 30초 쿨타임 / 1시간 5건 / 24시간 15건 / 10분 내 동일 제목·본문 차단
 *  · 댓글: 최근 10초 쿨타임 / 1시간 20건 / 24시간 60건 / 10분 내 동일 본문 차단
 *  · 플랫폼 총관리자(platform_role = 'admin')는 공지·운영 목적 예외
 *  · 실제 DB 작성 이력(created_at) 기준이라 새로고침·우회 요청도 동일하게 차단된다.
 */

export const POST_COOLDOWN_SECONDS = 30;
export const COMMENT_COOLDOWN_SECONDS = 10;
export const POST_HOURLY_LIMIT = 5;
export const POST_DAILY_LIMIT = 15;
export const COMMENT_HOURLY_LIMIT = 20;
export const COMMENT_DAILY_LIMIT = 60;
export const DUPLICATE_WINDOW_MINUTES = 10;

export type GuardResult = { ok: true } | { ok: false; status: number; error: string };

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const DUPLICATE_MS = DUPLICATE_WINDOW_MINUTES * 60 * 1000;

function normalizeText(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function latestMs(rows: { created_at?: string | null }[]): number {
  let latest = 0;
  for (const row of rows) {
    const ms = row.created_at ? new Date(row.created_at).getTime() : 0;
    if (Number.isFinite(ms) && ms > latest) latest = ms;
  }
  return latest;
}

function cooldownRemainingSeconds(rows: { created_at?: string | null }[], cooldownSeconds: number, nowMs: number): number {
  const latest = latestMs(rows);
  if (!latest) return 0;
  const elapsedSec = (nowMs - latest) / 1000;
  if (elapsedSec >= cooldownSeconds) return 0;
  return Math.max(1, Math.ceil(cooldownSeconds - elapsedSec));
}

type PostHistoryRow = { title?: string | null; content?: string | null; created_at?: string | null };
type CommentHistoryRow = { content?: string | null; created_at?: string | null };

async function loadPostHistory(memberId: string, sinceIso: string): Promise<PostHistoryRow[]> {
  const db = getDb();
  const [crewPosts, loungePosts] = await Promise.all([
    db
      .from("crew_posts")
      .select("title, content, created_at")
      .eq("author_id", memberId)
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false }),
    db
      .from("crew_lounge_posts")
      .select("title, content, created_at")
      .eq("author_id", memberId)
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false }),
  ]);
  if (crewPosts.error) console.error("[anti-spam] crew_posts history", crewPosts.error.message);
  if (loungePosts.error) console.error("[anti-spam] crew_lounge_posts history", loungePosts.error.message);
  return [
    ...((crewPosts.data ?? []) as PostHistoryRow[]),
    ...((loungePosts.data ?? []) as PostHistoryRow[]),
  ];
}

async function loadCommentHistory(memberId: string, sinceIso: string): Promise<CommentHistoryRow[]> {
  const db = getDb();
  const [crewComments, loungeComments] = await Promise.all([
    db
      .from("crew_post_comments")
      .select("content, created_at")
      .eq("author_id", memberId)
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false }),
    db
      .from("crew_lounge_comments")
      .select("content, created_at")
      .eq("author_id", memberId)
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false }),
  ]);
  if (crewComments.error) console.error("[anti-spam] crew_post_comments history", crewComments.error.message);
  if (loungeComments.error) console.error("[anti-spam] crew_lounge_comments history", loungeComments.error.message);
  return [
    ...((crewComments.data ?? []) as CommentHistoryRow[]),
    ...((loungeComments.data ?? []) as CommentHistoryRow[]),
  ];
}

export async function checkPostRateLimit(
  member: Pick<CrewMemberRow, "id" | "platform_role">,
  input: { title: string; content: string },
): Promise<GuardResult> {
  if (member.platform_role === "admin") return { ok: true };

  const nowMs = Date.now();
  const sinceIso = new Date(nowMs - DAY_MS).toISOString();
  const rows = await loadPostHistory(member.id, sinceIso);

  const newTitle = normalizeText(input.title);
  const newContent = normalizeText(input.content);
  const duplicate = rows.some((row) => {
    const created = row.created_at ? new Date(row.created_at).getTime() : 0;
    if (!Number.isFinite(created) || nowMs - created > DUPLICATE_MS) return false;
    const sameTitle = Boolean(newTitle) && normalizeText(row.title) === newTitle;
    const sameContent = Boolean(newContent) && normalizeText(row.content) === newContent;
    return sameTitle || sameContent;
  });
  if (duplicate) {
    return { ok: false, status: 429, error: "동일한 내용의 글을 연속으로 올릴 수 없습니다" };
  }

  const remaining = cooldownRemainingSeconds(rows, POST_COOLDOWN_SECONDS, nowMs);
  if (remaining > 0) {
    return { ok: false, status: 429, error: `잠시 후 다시 작성할 수 있습니다 (${remaining}초 남음)` };
  }

  const inLastHour = rows.filter((row) => {
    const created = row.created_at ? new Date(row.created_at).getTime() : 0;
    return Number.isFinite(created) && nowMs - created < HOUR_MS;
  }).length;
  if (inLastHour >= POST_HOURLY_LIMIT) {
    return {
      ok: false,
      status: 429,
      error: `글쓰기 제한을 초과했습니다. 1시간에 최대 ${POST_HOURLY_LIMIT}건까지 작성할 수 있습니다.`,
    };
  }
  if (rows.length >= POST_DAILY_LIMIT) {
    return {
      ok: false,
      status: 429,
      error: `글쓰기 제한을 초과했습니다. 24시간에 최대 ${POST_DAILY_LIMIT}건까지 작성할 수 있습니다.`,
    };
  }
  return { ok: true };
}

export async function checkCommentRateLimit(
  member: Pick<CrewMemberRow, "id" | "platform_role">,
  input: { content: string },
): Promise<GuardResult> {
  if (member.platform_role === "admin") return { ok: true };

  const nowMs = Date.now();
  const sinceIso = new Date(nowMs - DAY_MS).toISOString();
  const rows = await loadCommentHistory(member.id, sinceIso);

  const newContent = normalizeText(input.content);
  const duplicate = rows.some((row) => {
    const created = row.created_at ? new Date(row.created_at).getTime() : 0;
    if (!Number.isFinite(created) || nowMs - created > DUPLICATE_MS) return false;
    return Boolean(newContent) && normalizeText(row.content) === newContent;
  });
  if (duplicate) {
    return { ok: false, status: 429, error: "동일한 내용의 글을 연속으로 올릴 수 없습니다" };
  }

  const remaining = cooldownRemainingSeconds(rows, COMMENT_COOLDOWN_SECONDS, nowMs);
  if (remaining > 0) {
    return { ok: false, status: 429, error: `잠시 후 다시 작성할 수 있습니다 (${remaining}초 남음)` };
  }

  const inLastHour = rows.filter((row) => {
    const created = row.created_at ? new Date(row.created_at).getTime() : 0;
    return Number.isFinite(created) && nowMs - created < HOUR_MS;
  }).length;
  if (inLastHour >= COMMENT_HOURLY_LIMIT) {
    return {
      ok: false,
      status: 429,
      error: `댓글 작성 제한을 초과했습니다. 1시간에 최대 ${COMMENT_HOURLY_LIMIT}건까지 작성할 수 있습니다.`,
    };
  }
  if (rows.length >= COMMENT_DAILY_LIMIT) {
    return {
      ok: false,
      status: 429,
      error: `댓글 작성 제한을 초과했습니다. 24시간에 최대 ${COMMENT_DAILY_LIMIT}건까지 작성할 수 있습니다.`,
    };
  }
  return { ok: true };
}
