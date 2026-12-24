import type { SupabaseClient } from "@supabase/supabase-js";

import {
  evaluateBadges,
  summarizeBadgeLogs,
  type BadgeLogLike,
  type MemberBadgeCommunityStats,
  type MemberBadgeResult,
  type MemberBadgeSummary,
  type OfficialRecordLite,
} from "@/lib/badges";
import { todayKstDateKey } from "@/lib/kst";

export type BadgeMemberRef = {
  id: string;
  crew_id?: string | null;
  team_id?: string | null;
};

type CountLike = { count?: number | null } | null | undefined;

function countOf(res: CountLike): number {
  const n = Number(res?.count ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * 회원 1명의 50종 뱃지 판정 — 필요한 조회를 모두 병렬(Promise.all)로 한 번에 모아 계산한다.
 *  · 가민 연동 · 마일리지 로그(시작 시각용 raw_payload 포함) · 공식 인증 기록
 *  · 정기런 출석 인정 · 크루방/광장 작성 글 · 팔로워 · 크루 챌린지 참여
 *  · 각 조회는 실패해도 0/빈 배열로 안전하게 처리해 뱃지 화면이 막히지 않는다.
 */
export async function loadMemberBadges(
  db: SupabaseClient,
  member: BadgeMemberRef,
  todayInput?: string,
): Promise<{ badges: MemberBadgeResult[]; summary: MemberBadgeSummary; community: MemberBadgeCommunityStats }> {
  const today = todayInput ?? todayKstDateKey();
  const [connRes, logsRes, officialRes, attendRes, roomPostsRes, loungePostsRes, followersRes, challengesRes] =
    await Promise.all([
      db.from("crew_garmin_connections").select("member_id").eq("member_id", member.id).maybeSingle(),
      db
        .from("crew_mileage_logs")
        .select("activity_date, distance_km, credited_km, mileage_counted, raw_payload")
        .eq("member_id", member.id),
      db
        .from("crew_official_records")
        .select("distance, record_seconds, status")
        .eq("member_id", member.id)
        .eq("status", "active"),
      db
        .from("crew_attendance_records")
        .select("id", { count: "exact", head: true })
        .eq("member_id", member.id)
        .eq("status", "attended"),
      db.from("crew_posts").select("id", { count: "exact", head: true }).eq("author_id", member.id),
      db.from("crew_lounge_posts").select("id", { count: "exact", head: true }).eq("author_id", member.id),
      db
        .from("crew_author_subscriptions")
        .select("id", { count: "exact", head: true })
        .eq("author_member_id", member.id),
      member.crew_id
        ? db.from("crew_challenges").select("id, mode, created_by").eq("crew_id", member.crew_id)
        : Promise.resolve({ data: [] as { id: string; mode: string | null; created_by: string | null }[] }),
    ]);

  const garminConnected = Boolean((connRes as { data?: { member_id?: string } | null }).data?.member_id);
  const logs = ((logsRes as { data?: BadgeLogLike[] | null }).data ?? []) as BadgeLogLike[];
  const officialRecords = ((officialRes as { data?: OfficialRecordLite[] | null }).data ?? []) as OfficialRecordLite[];

  type ChallengeLite = { id: string; mode: string | null; created_by: string | null };
  const challenges = ((challengesRes as { data?: ChallengeLite[] | null }).data ?? []) as ChallengeLite[];
  const challengeCount = challenges.filter(
    (c) =>
      c.created_by === member.id ||
      c.mode === "individual" ||
      (c.mode === "team" && Boolean(member.team_id)),
  ).length;

  const community: MemberBadgeCommunityStats = {
    attendanceCount: countOf(attendRes as CountLike),
    postCount: countOf(roomPostsRes as CountLike) + countOf(loungePostsRes as CountLike),
    followerCount: countOf(followersRes as CountLike),
    challengeCount,
  };

  const summary = summarizeBadgeLogs(logs, today);
  const badges = evaluateBadges({ today, summary, garminConnected, officialRecords, community });
  return { badges, summary, community };
}
