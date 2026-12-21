import {
  cardBorderClass,
  cardFontClass,
  normalizeBorderStyle,
  normalizeFontStyle,
  normalizeRegion,
} from "@/lib/card-styles";
import { getCurrentSeason, getSeasonLogs } from "@/lib/data";
import { getDb } from "@/lib/supabase";
import { buildCrewStats } from "@/lib/stats";
import type { CrewSeasonEntryRow, CrewRow } from "@/lib/types";

/** 활성 점수 산정 기준 (최근 28일) */
export const SCORE_WINDOW_DAYS = 28;
export const SCORE_WEIGHTS = {
  member: 4,
  run: 5,
  km: 1.5,
  post: 3,
  rsvp: 2,
} as const;

export type CrewScoreBreakdown = {
  members: number;
  runs: number;
  km: number;
  posts: number;
  rsvps: number;
};

export type CrewDirectoryEntry = {
  id: string;
  name: string;
  tagline: string | null;
  color: string;
  region: string;
  regionCity: string | null;
  mainSpot: string | null;
  description: string | null;
  regularRunInfo: string | null;
  borderStyle: string;
  fontStyle: string;
  borderClass: string;
  fontClass: string;
  memberCount: number;
  recentRunCount: number;
  recentKm: number;
  recentPostCount: number;
  recentRsvpCount: number;
  score: number;
  breakdown: CrewScoreBreakdown;
  seasonTotalKm: number | null;
  seasonAvgPerMemberKm: number | null;
  seasonRank: number | null;
};

export type CrewDirectoryData = {
  entries: CrewDirectoryEntry[];
  seasonName: string | null;
  seasonCrewCount: number;
  windowDays: number;
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** 광장 크루 탐색용 — 지역·활성 점수·이번 시즌 기록을 포함한 크루 목록 (점수 높은 순) */
export async function getCrewDirectory(): Promise<CrewDirectoryData> {
  const empty: CrewDirectoryData = {
    entries: [],
    seasonName: null,
    seasonCrewCount: 0,
    windowDays: SCORE_WINDOW_DAYS,
  };
  try {
    const db = getDb();
    const cutoff = new Date(Date.now() - SCORE_WINDOW_DAYS * 86_400_000).toISOString();
    const cutoffDay = cutoff.slice(0, 10);

    const [crewsRes, membersRes, logsRes, postsRes, rsvpsRes, loungeRes] = await Promise.all([
      db.from("crews").select("*").order("created_at", { ascending: true }),
      db.from("crew_members").select("id, crew_id"),
      db
        .from("crew_mileage_logs")
        .select("crew_id, credited_km, activity_date")
        .gte("activity_date", cutoffDay),
      db.from("crew_posts").select("id, crew_id, created_at"),
      db.from("crew_meetup_rsvps").select("post_id, created_at").gte("created_at", cutoff),
      db.from("crew_lounge_posts").select("author_id, created_at").gte("created_at", cutoff),
    ]);

    const crews = ((crewsRes.data as CrewRow[]) ?? []).filter(
      (c) => (c.approval_status ?? "approved") === "approved",
    );
    const members = (membersRes.data as { id: string; crew_id: string }[]) ?? [];
    const recentLogs =
      (logsRes.data as { crew_id: string; credited_km: number | string; activity_date: string }[]) ?? [];
    const posts =
      (postsRes.data as { id: string; crew_id: string; created_at: string }[]) ?? [];
    const rsvps = (rsvpsRes.data as { post_id: string; created_at: string }[]) ?? [];
    const loungePosts = (loungeRes.data as { author_id: string | null; created_at: string }[]) ?? [];

    const crewOfMember = new Map(members.map((m) => [m.id, m.crew_id]));
    const crewOfPost = new Map(posts.map((p) => [p.id, p.crew_id]));

    const memberCountByCrew = new Map<string, number>();
    for (const m of members) {
      memberCountByCrew.set(m.crew_id, (memberCountByCrew.get(m.crew_id) ?? 0) + 1);
    }
    const runsByCrew = new Map<string, number>();
    const kmByCrew = new Map<string, number>();
    for (const log of recentLogs) {
      runsByCrew.set(log.crew_id, (runsByCrew.get(log.crew_id) ?? 0) + 1);
      kmByCrew.set(log.crew_id, (kmByCrew.get(log.crew_id) ?? 0) + Number(log.credited_km ?? 0));
    }
    const postsByCrew = new Map<string, number>();
    for (const p of posts) {
      if (p.created_at >= cutoff) postsByCrew.set(p.crew_id, (postsByCrew.get(p.crew_id) ?? 0) + 1);
    }
    for (const lp of loungePosts) {
      const cid = lp.author_id ? crewOfMember.get(lp.author_id) : null;
      if (cid) postsByCrew.set(cid, (postsByCrew.get(cid) ?? 0) + 1);
    }
    const rsvpsByCrew = new Map<string, number>();
    for (const r of rsvps) {
      const cid = crewOfPost.get(r.post_id);
      if (cid) rsvpsByCrew.set(cid, (rsvpsByCrew.get(cid) ?? 0) + 1);
    }

    // 이번 시즌(진행 중이거나 종료된 대표 시즌) 기록
    let seasonName: string | null = null;
    let seasonCrewCount = 0;
    const seasonByCrew = new Map<string, { totalKm: number; avgPerMemberKm: number; rank: number }>();
    try {
      const current = await getCurrentSeason();
      if (current && current.phase !== "scheduled") {
        seasonName = current.season.name;
        const seasonLogs = await getSeasonLogs(current.season);
        const stats = buildCrewStats({
          crews,
          entries: current.entries as CrewSeasonEntryRow[],
          members,
          logs: seasonLogs,
        })
          .filter((s) => s.entry !== null)
          .sort((a, b) => b.totalKm - a.totalKm || b.avgPerMemberKm - a.avgPerMemberKm);
        seasonCrewCount = stats.length;
        stats.forEach((s, i) => {
          seasonByCrew.set(s.crew.id, {
            totalKm: s.totalKm,
            avgPerMemberKm: s.avgPerMemberKm,
            rank: i + 1,
          });
        });
      }
    } catch {
      // 시즌 정보를 못 읽어도 크루 탐색은 계속 보여 준다
    }

    const entries: CrewDirectoryEntry[] = crews.map((crew) => {
      const memberCount = memberCountByCrew.get(crew.id) ?? 0;
      const recentRunCount = runsByCrew.get(crew.id) ?? 0;
      const recentKm = round1(kmByCrew.get(crew.id) ?? 0);
      const recentPostCount = postsByCrew.get(crew.id) ?? 0;
      const recentRsvpCount = rsvpsByCrew.get(crew.id) ?? 0;
      const breakdown: CrewScoreBreakdown = {
        members: memberCount * SCORE_WEIGHTS.member,
        runs: recentRunCount * SCORE_WEIGHTS.run,
        km: Math.round(recentKm * SCORE_WEIGHTS.km),
        posts: recentPostCount * SCORE_WEIGHTS.post,
        rsvps: recentRsvpCount * SCORE_WEIGHTS.rsvp,
      };
      const score = breakdown.members + breakdown.runs + breakdown.km + breakdown.posts + breakdown.rsvps;
      const season = seasonByCrew.get(crew.id) ?? null;
      const borderStyle = normalizeBorderStyle(crew.card_border_style);
      const fontStyle = normalizeFontStyle(crew.card_font_style);
      return {
        id: crew.id,
        name: crew.name,
        tagline: crew.tagline,
        color: crew.color,
        region: normalizeRegion(crew.region),
        regionCity: crew.region_city ?? null,
        mainSpot: crew.main_spot ?? null,
        description: crew.description ?? null,
        regularRunInfo: crew.regular_run_info ?? null,
        borderStyle,
        fontStyle,
        borderClass: cardBorderClass(borderStyle),
        fontClass: cardFontClass(fontStyle),
        memberCount,
        recentRunCount,
        recentKm,
        recentPostCount,
        recentRsvpCount,
        score,
        breakdown,
        seasonTotalKm: season ? season.totalKm : null,
        seasonAvgPerMemberKm: season ? season.avgPerMemberKm : null,
        seasonRank: season ? season.rank : null,
      };
    });

    entries.sort(
      (a, b) =>
        b.score - a.score ||
        b.memberCount - a.memberCount ||
        b.recentKm - a.recentKm ||
        a.name.localeCompare(b.name),
    );

    return { entries, seasonName, seasonCrewCount, windowDays: SCORE_WINDOW_DAYS };
  } catch (error) {
    console.error("[crew-directory] getCrewDirectory", error instanceof Error ? error.message : error);
    return empty;
  }
}
