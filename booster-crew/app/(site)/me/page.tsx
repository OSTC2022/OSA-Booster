import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { MeView, type MyMarathonItem } from "@/components/me-view";
import { getSession, isApprovedMember, isPendingCrewMember } from "@/lib/auth";
import { getCurrentSeason, getMembersByCrew, getSeasonLogs, getTeamsByCrew } from "@/lib/data";
import { diffDateKeys, formatKoreanDate, todayKstDateKey } from "@/lib/kst";
import { resolveRules } from "@/lib/rules";
import { buildMemberStats } from "@/lib/stats";
import { loadVdotGarminLogs } from "@/lib/garmin-vdot-source";
import { getDb } from "@/lib/supabase";
import { computeVdotTrainingSummary } from "@/lib/training-vdot";
import type { CrewGarminConnectionRow, CrewMileageLogRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "내 기록" };

type SharedEventRow = {
  id: string;
  title: string;
  event_date: string | null;
  location_label: string | null;
  region: string | null;
  status: string | null;
  detail_url: string | null;
  homepage_url: string | null;
  registration_url: string | null;
};

type SignupRow = {
  event_id: string;
  distances: string[] | null;
};

function distanceLabel(d: string): string {
  const raw = String(d ?? "").trim().toLowerCase();
  if (raw === "5km" || raw === "5k") return "5K";
  if (raw === "10km" || raw === "10k") return "10K";
  if (raw === "half" || raw === "21km" || raw === "하프") return "Half";
  if (raw === "full" || raw === "42km" || raw === "풀") return "Full";
  return String(d ?? "");
}

export default async function MePage({
  searchParams,
}: {
  searchParams: Promise<{ garmin?: string; reason?: string; bf?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login?next=/me");
  if (isPendingCrewMember(session)) redirect("/home");
  const { member } = session;
  const crew = session.crew;
  const today = todayKstDateKey();

  const pbInput = {
    pb5k: member.pb_5k ?? "",
    pb10k: member.pb_10k ?? "",
    pbHalf: member.pb_half ?? "",
    pbFull: member.pb_full ?? "",
  };

  // 무소속 회원·가입 승인 대기 회원 — 가민 기록이 없으므로 VDOT는 안내만 보여주고 계정 설정은 /account 로 안내
  if (!crew || !isApprovedMember(member)) {
    const placeholderCrew = {
      id: "",
      name:
        member.join_status === "pending" && crew
          ? `${crew.name} · 승인 대기`
          : crew
            ? `${crew.name} · 승인 대기`
            : "무소속",
      color: crew?.color ?? "#2563eb",
    };
    const vdot = computeVdotTrainingSummary({ garminLogs: [], today });
    return (
      <MeView
        today={today}
        crewless
        member={{ name: member.name, crewRole: member.crew_role, platformRole: member.platform_role }}
        crew={placeholderCrew}
        team={null}
        garmin={{ connected: false, connectedAt: null, garminUserId: null }}
        season={null}
        summary={{ totalKm: 0, runCount: 0, rank: null, memberCount: 0 }}
        records={[]}
        banner={null}
        vdot={vdot}
        marathons={[]}
        pb={{
          featuredPb: member.featured_pb ?? "full",
          pb5k: pbInput.pb5k,
          pb10k: pbInput.pb10k,
          pbHalf: pbInput.pbHalf,
          pbFull: pbInput.pbFull,
        }}
      />
    );
  }

  const db = getDb();
  const current = await getCurrentSeason();
  const season = current?.season ?? null;
  const seasonPhase = current?.phase ?? null;
  const entry = current?.entries.find((e) => e.crew_id === crew.id) ?? null;

  const [teams, members, seasonLogs, connRes, myLogsRes, signupsRes] = await Promise.all([
    getTeamsByCrew(crew.id),
    getMembersByCrew(crew.id),
    season ? getSeasonLogs(season, crew.id) : Promise.resolve([] as CrewMileageLogRow[]),
    db
      .from("crew_garmin_connections")
      .select("garmin_user_id, connected_at, permissions")
      .eq("member_id", member.id)
      .maybeSingle(),
    db
      .from("crew_mileage_logs")
      .select("*")
      .eq("member_id", member.id)
      .order("activity_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(120),
    db
      .from("crew_shared_marathon_signups")
      .select("event_id, distances, created_at")
      .eq("member_id", member.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const conn = (connRes.data as Pick<CrewGarminConnectionRow, "garmin_user_id" | "connected_at" | "permissions"> | null) ?? null;
  // 과거 가민 기록 불러오기(백필) 최근 요청 상태 — garmin_backfill_log 의 최신 행
  let garminBackfill: { status: string; message: string | null; requestedAt: string | null } | null = null;
  if (conn?.garmin_user_id) {
    const { data: bfRow, error: bfError } = await db
      .from("garmin_backfill_log")
      .select("status, message, requested_at")
      .eq("garmin_user_id", conn.garmin_user_id)
      .eq("summary_type", "activities")
      .order("requested_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (bfError) {
      if (bfError.code !== "42P01" && bfError.code !== "PGRST205") {
        console.warn("[me] garmin_backfill_log lookup failed", bfError.message);
      }
    } else if (bfRow) {
      const row = bfRow as { status: string; message: string | null; requested_at: string | null };
      garminBackfill = { status: row.status, message: row.message, requestedAt: row.requested_at };
    }
  }
  const team = teams.find((t) => t.id === member.team_id) ?? null;
  const memberStats = buildMemberStats({ members, logs: seasonLogs });
  const myStat = memberStats.find((s) => s.member.id === member.id);
  const myRank = memberStats.findIndex((s) => s.member.id === member.id) + 1;
  const rules = season ? resolveRules(season, entry) : null;

  // VDOT·훈련 페이스는 연동 시점(connected_at) 제한 없이 기존 가민 러닝 기록을 그대로 활용한다.
  const vdotSource = await loadVdotGarminLogs(db, member, {
    crewGarminUserId: conn?.garmin_user_id ?? null,
  });
  const vdot = computeVdotTrainingSummary({ garminLogs: vdotSource.logs, today });

  const signups = (signupsRes.data as SignupRow[]) ?? [];
  const eventIds = Array.from(new Set(signups.map((s) => s.event_id).filter(Boolean)));
  let eventRows: SharedEventRow[] = [];
  if (eventIds.length > 0) {
    const { data } = await db
      .from("crew_shared_marathons")
      .select("id, title, event_date, location_label, region, status, detail_url, homepage_url, registration_url")
      .in("id", eventIds);
    eventRows = (data as SharedEventRow[]) ?? [];
  }
  const eventMap = new Map(eventRows.map((e) => [e.id, e]));
  const marathons: MyMarathonItem[] = signups
    .map((s) => {
      const ev = eventMap.get(s.event_id);
      if (!ev) return null;
      const dateKey = ev.event_date ? String(ev.event_date).slice(0, 10) : "";
      const past = dateKey ? dateKey < today : false;
      const diff = dateKey ? diffDateKeys(today, dateKey) : null;
      const ddayLabel = past ? null : diff === 0 ? "D-DAY" : diff !== null ? `D-${Math.max(0, diff)}` : null;
      return {
        id: ev.id,
        title: ev.title,
        eventDate: dateKey,
        dateLabel: dateKey ? formatKoreanDate(dateKey) : "날짜 미정",
        region: ev.region ?? null,
        location: ev.location_label ?? null,
        distances: (s.distances ?? []).map(distanceLabel),
        status: past ? "past" : (ev.status ?? "upcoming"),
        ddayLabel,
        detailUrl: ev.detail_url ?? ev.homepage_url ?? ev.registration_url ?? null,
      } satisfies MyMarathonItem;
    })
    .filter((m): m is MyMarathonItem => m !== null)
    .sort((a, b) => {
      if (a.status === "past" && b.status !== "past") return 1;
      if (a.status !== "past" && b.status === "past") return -1;
      return a.status === "past" ? b.eventDate.localeCompare(a.eventDate) : a.eventDate.localeCompare(b.eventDate);
    });

  return (
    <MeView
      today={today}
      member={{
        name: member.name,
        crewRole: member.crew_role,
        platformRole: member.platform_role,
      }}
      crew={{ id: crew.id, name: crew.name, color: crew.color }}
      team={team ? { name: team.name, color: team.color } : null}
      garmin={
        conn
          ? {
              connected: true,
              connectedAt: conn.connected_at,
              garminUserId: conn.garmin_user_id,
              backfill: garminBackfill,
            }
          : { connected: false, connectedAt: null, garminUserId: null, backfill: null }
      }
      season={
        season && rules
          ? {
              id: season.id,
              name: season.name,
              startDate: season.start_date,
              endDate: season.end_date,
              joined: Boolean(entry),
              phase: seasonPhase ?? "ended",
              startsAt: season.starts_at,
              endsAt: season.ends_at,
              rules: {
                allowedTypes: rules.allowedTypes,
                minDistanceKm: rules.minDistanceKm,
                dailyMaxKm: rules.dailyMaxKm,
                weekendBonusMultiplier: rules.weekendBonusMultiplier,
              },
            }
          : null
      }
      summary={{
        totalKm: myStat?.totalKm ?? 0,
        runCount: myStat?.runCount ?? 0,
        rank: myStat && myStat.totalKm > 0 ? myRank : null,
        memberCount: memberStats.length,
      }}
      records={(myLogsRes.data as CrewMileageLogRow[]) ?? []}
      banner={sp.garmin ? { status: sp.garmin, reason: sp.reason ?? "", bf: sp.bf ?? "" } : null}
      vdot={vdot}
      marathons={marathons}
      pb={{
        featuredPb: member.featured_pb ?? "full",
        pb5k: pbInput.pb5k,
        pb10k: pbInput.pb10k,
        pbHalf: pbInput.pbHalf,
        pbFull: pbInput.pbFull,
      }}
    />
  );
}
