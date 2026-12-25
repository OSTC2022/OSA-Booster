import type { SupabaseClient } from "@supabase/supabase-js";

import {
  INVITE_EVENT_TYPE,
  aggregateInviteEvents,
  inviteConversionRate,
  sanitizeInviteSlug,
  type InviteEventRow,
  type InviteLinkStat,
} from "@/lib/invite-links";

/** 초대 링크 유입·가입 이벤트 테이블 (supabase/057_crew_invite_events.sql) */
export const INVITE_EVENTS_TABLE = "crew_invite_events";

/**
 * 회원가입 성공 시 호출 — 첫 유입 슬러그(쿠키 crewone_from)로 signup 이벤트를 남기고
 * crew_members.signup_source 도 함께 기록한다.
 *  · 어느 단계가 실패해도 가입 흐름에는 영향을 주지 않는다(모두 삼킴 — best-effort).
 */
export async function recordInviteSignup(
  db: SupabaseClient,
  memberId: string,
  slugRaw: string | null | undefined,
): Promise<boolean> {
  const slug = sanitizeInviteSlug(slugRaw);
  if (!slug || !memberId) return false;
  try {
    const { error } = await db.from(INVITE_EVENTS_TABLE).insert({
      slug,
      event_type: INVITE_EVENT_TYPE.signup,
      member_id: memberId,
      path: null,
    });
    // 선택 컬럼 — 마이그레이션 전이거나 실패해도 무시
    await db.from("crew_members").update({ signup_source: slug }).eq("id", memberId);
    return !error;
  } catch {
    return false;
  }
}

type InviteStatsRawRow = {
  slug?: unknown;
  visits?: unknown;
  signups?: unknown;
  last_visit_at?: string | null;
  first_visit_at?: string | null;
};

/**
 * /admin 초대 링크 유입 집계 — 슬러그별 방문수·가입수·전환율·최근 방문 시각.
 *  · 1순위: SQL 집계 함수 crew_invite_stats() (057 마이그레이션)
 *  · 실패 시: 이벤트 행을 읽어 JS 로 같은 집계(폴백) — 어떤 경우에도 예외를 던지지 않는다.
 */
export async function getInviteLinkStats(db: SupabaseClient): Promise<InviteLinkStat[]> {
  try {
    const { data, error } = await db.rpc("crew_invite_stats");
    if (!error && Array.isArray(data)) {
      return (data as InviteStatsRawRow[])
        .map((row) => {
          const slug = sanitizeInviteSlug(row.slug);
          if (!slug) return null;
          const visits = Number(row.visits ?? 0) || 0;
          const signups = Number(row.signups ?? 0) || 0;
          return {
            slug,
            visits,
            signups,
            conversionRate: inviteConversionRate(visits, signups),
            lastVisitAt: typeof row.last_visit_at === "string" ? row.last_visit_at : null,
            firstVisitAt: typeof row.first_visit_at === "string" ? row.first_visit_at : null,
          } satisfies InviteLinkStat;
        })
        .filter((row): row is InviteLinkStat => row !== null);
    }
  } catch {
    /* 아래 폴백으로 */
  }
  try {
    const { data, error } = await db
      .from(INVITE_EVENTS_TABLE)
      .select("slug, event_type, created_at")
      .order("created_at", { ascending: false })
      .limit(50_000);
    if (error || !Array.isArray(data)) return [];
    return aggregateInviteEvents(data as InviteEventRow[]);
  } catch {
    return [];
  }
}
