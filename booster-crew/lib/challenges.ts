import { diffDateKeys, formatKoreanDate, isDateKey, todayKstDateKey } from "@/lib/kst";
import { round2 } from "@/lib/rules";
import { getDb } from "@/lib/supabase";
import type {
  CrewChallengeAdjustmentRow,
  CrewChallengeEventRow,
  CrewChallengeMode,
  CrewChallengeRow,
  CrewChallengeScope,
  CrewMileageLogRow,
  CrewTeamRow,
} from "@/lib/types";

/**
 * 크루방 내부 마일리지 챌린지 (원스텝 "이겨라" 마일리지 챌린지 벤치마킹)
 *  · 크루장·운영진이 룰(제목·설명/보상·개인전/팀전·기간·목표 km·인정 최소 거리·인정 종목)을 정해 시작/종료
 *  · 집계는 crew_mileage_logs(mileage_counted = true) 중 챌린지 기간·룰에 맞는 기록을 자동 합산
 *  · 핸디캡(+km)·패널티(-km) 보정(개인/팀)과 깜짝 이벤트·선물을 크루장·운영진이 부여
 *  · 개인전 = 멤버별 순위·거리·횟수·진행률 / 팀전 = 팀 합계·1인 평균·기여 순위
 */

export const CHALLENGE_MODE_LABEL: Record<CrewChallengeMode, string> = {
  individual: "개인전",
  team: "팀전",
};

export const CHALLENGE_SCOPE_LABEL: Record<CrewChallengeScope, string> = {
  all: "전체 (야외·트레드밀·트레일·트랙)",
  outdoor: "실외 러닝 (트레드밀 제외)",
};

export const CHALLENGE_SCOPE_SHORT: Record<CrewChallengeScope, string> = {
  all: "전체 종목",
  outdoor: "실외 러닝 (트레드밀 제외)",
};

/** 인정 최소 거리 선택지 (km) — 직접 숫자 입력도 허용 */
export const CHALLENGE_MIN_DISTANCE_OPTIONS = [0, 1, 2, 3, 5, 10] as const;

export type ChallengeInput = {
  title: string;
  mode: CrewChallengeMode;
  startDate: string;
  endDate: string;
  targetKm: number;
  minDistanceKm: number;
  /** 하루 개인 최대 인정 거리(km) — null = 무제한 */
  dailyMaxKm: number | null;
  scope: CrewChallengeScope;
  rewardText: string;
};

function isValidDateKey(value: string): boolean {
  if (!isDateKey(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** 챌린지 생성/수정 입력 검증 */
export function parseChallengeInput(
  body: Record<string, unknown>,
): { ok: true; value: ChallengeInput } | { ok: false; error: string } {
  const title = String(typeof body.title === "string" ? body.title : "").trim().replace(/\s+/g, " ");
  if (!title) return { ok: false, error: "챌린지 제목을 입력해 주세요." };
  if (title.length > 50) return { ok: false, error: "챌린지 제목은 50자 이하로 입력해 주세요." };

  const rawMode = String(body.mode ?? "").trim();
  if (rawMode !== "individual" && rawMode !== "team") {
    return { ok: false, error: "챌린지 방식을 개인전 또는 팀전으로 선택해 주세요." };
  }
  const mode: CrewChallengeMode = rawMode;

  const startDate = String(body.startDate ?? "").trim().slice(0, 10);
  const endDate = String(body.endDate ?? "").trim().slice(0, 10);
  if (!isValidDateKey(startDate) || !isValidDateKey(endDate)) {
    return { ok: false, error: "시작일과 종료일을 올바른 날짜로 선택해 주세요." };
  }
  if (endDate < startDate) {
    return { ok: false, error: "종료일은 시작일과 같거나 이후여야 합니다." };
  }
  const days = diffDateKeys(startDate, endDate) + 1;
  if (days > 366) return { ok: false, error: "챌린지 기간은 최대 1년(366일)까지 설정할 수 있습니다." };

  const targetKm = Number(body.targetKm);
  if (!Number.isFinite(targetKm) || targetKm <= 0 || targetKm > 100000) {
    return { ok: false, error: "목표 거리(km)는 0보다 큰 숫자로 입력해 주세요." };
  }

  const minRaw = body.minDistanceKm;
  const minDistanceKm = minRaw === "" || minRaw === null || minRaw === undefined ? 1 : Number(minRaw);
  if (!Number.isFinite(minDistanceKm) || minDistanceKm < 0 || minDistanceKm > 1000) {
    return { ok: false, error: "인정 최소 거리(km)는 0 이상의 숫자로 입력해 주세요." };
  }

  const dailyRaw = body.dailyMaxKm;
  let dailyMaxKm: number | null = null;
  if (dailyRaw !== "" && dailyRaw !== null && dailyRaw !== undefined) {
    const n = Number(dailyRaw);
    if (!Number.isFinite(n) || n <= 0 || n > 1000) {
      return {
        ok: false,
        error: "하루 개인 최대 인정 거리(km)는 0보다 큰 숫자로 입력하거나, 비워 두면 무제한입니다.",
      };
    }
    dailyMaxKm = Math.round(n * 100) / 100;
  }

  const scopeRaw = String(body.scope ?? "all").trim();
  if (scopeRaw !== "all" && scopeRaw !== "outdoor") {
    return { ok: false, error: "인정 종목은 전체 또는 실외 러닝 중에서 선택해 주세요." };
  }
  const scope: CrewChallengeScope = scopeRaw;

  const rewardText = String(typeof body.rewardText === "string" ? body.rewardText : "").trim().slice(0, 300);

  return {
    ok: true,
    value: {
      title,
      mode,
      startDate,
      endDate,
      targetKm: Math.round(targetKm * 100) / 100,
      minDistanceKm: Math.round(minDistanceKm * 100) / 100,
      dailyMaxKm,
      scope,
      rewardText,
    },
  };
}

/** 챌린지 기간·룰에 맞는 마일리지 기록인지 판별 */
export function isChallengeLogEligible(
  log: Pick<CrewMileageLogRow, "activity_date" | "distance_km" | "credited_km" | "activity_type" | "mileage_counted">,
  challenge: Pick<CrewChallengeRow, "start_date" | "end_date" | "min_distance_km" | "activity_scope">,
): boolean {
  if (log.mileage_counted === false) return false;
  const date = String(log.activity_date ?? "").slice(0, 10);
  if (!isDateKey(date)) return false;
  if (date < challenge.start_date || date > challenge.end_date) return false;
  if (Number(log.distance_km ?? 0) < Number(challenge.min_distance_km ?? 0)) return false;
  if (challenge.activity_scope === "outdoor") {
    const type = String(log.activity_type ?? "").toUpperCase();
    if (type.includes("TREADMILL") || type.includes("INDOOR") || type.includes("VIRTUAL")) return false;
  }
  return true;
}

export type ChallengeMemberStanding = {
  memberId: string;
  name: string;
  avatarUrl: string | null;
  crewRole: string;
  teamId: string | null;
  teamName: string | null;
  teamColor: string | null;
  totalKm: number;
  runCount: number;
  /** 적용된 핸디캡(+)/패널티(-) 합계(km) — 0이면 표시하지 않음 */
  adjustmentKm: number;
  /** 목표 거리 대비 진행률(%). 개인전 = 1인 목표, 팀전 = 팀 목표(멤버는 팀 진행률) */
  progressPct: number;
  /** 0km 이면 null */
  rank: number | null;
};

export type ChallengeTeamStanding = {
  teamId: string;
  name: string;
  color: string;
  description: string | null;
  totalKm: number;
  avgPerMemberKm: number;
  memberCount: number;
  runCount: number;
  /** 팀에 반영된 보정 합계(팀 보정 + 팀원 개인 보정) */
  adjustmentKm: number;
  progressPct: number;
  rank: number | null;
  contributors: ChallengeMemberStanding[];
};

export type ChallengeAdjustmentView = {
  id: string;
  targetType: "member" | "team";
  targetId: string | null;
  targetName: string;
  teamId: string | null;
  teamName: string | null;
  km: number;
  reason: string | null;
  createdByName: string | null;
  createdAtLabel: string;
  revoked: boolean;
  revokedAtLabel: string | null;
};

export type ChallengeEventView = {
  id: string;
  challengeId: string;
  kind: "event" | "gift";
  title: string;
  description: string | null;
  /** 특정 날짜(선택, YYYY-MM-DD) */
  eventDate: string | null;
  /** true = 해당 날짜 하루 개인 최대 인정 거리 상한 해제 */
  unlockDailyLimit: boolean;
  isActive: boolean;
  createdAtLabel: string;
  endedAtLabel: string | null;
};

export type ChallengeWinner = {
  kind: "team" | "individual";
  id: string;
  name: string;
  totalKm: number;
  color: string | null;
} | null;

export type ChallengeBoard = {
  id: string;
  crewId: string;
  title: string;
  mode: CrewChallengeMode;
  status: "active" | "ended";
  startDate: string;
  endDate: string;
  targetKm: number;
  minDistanceKm: number;
  /** 하루 개인 최대 인정 거리(km) — null = 무제한 */
  dailyMaxKm: number | null;
  scope: CrewChallengeScope;
  rewardText: string | null;
  /** 일일 상한 해제(깜짝 이벤트)가 적용된 날짜 목록 (YYYY-MM-DD) */
  unlockedDates: string[];
  periodLabel: string;
  dayLabel: string;
  periodPct: number;
  totalKm: number;
  totalRuns: number;
  memberCount: number;
  activeMemberCount: number;
  individual: ChallengeMemberStanding[];
  teams: ChallengeTeamStanding[];
  unassignedCount: number;
  winner: ChallengeWinner;
  endedAtLabel: string | null;
  createdAt: string;
  /** 핸디캡/패널티 보정 이력 (취소된 항목 포함, revoked=true 로 구분) */
  adjustments: ChallengeAdjustmentView[];
};

type ChallengeMemberLite = {
  id: string;
  name: string;
  avatar_url?: string | null;
  crew_role?: string | null;
  team_id?: string | null;
};

type ChallengeLogLite = Pick<
  CrewMileageLogRow,
  | "member_id"
  | "crew_id"
  | "activity_date"
  | "distance_km"
  | "credited_km"
  | "activity_type"
  | "mileage_counted"
  | "team_id"
>;

export function buildChallengeBoard(input: {
  challenge: CrewChallengeRow;
  members: ChallengeMemberLite[];
  teams: CrewTeamRow[];
  logs: ChallengeLogLite[];
  adjustments?: CrewChallengeAdjustmentRow[];
  /** 깜짝 이벤트(일일 상한 해제) 판별용 — 활성 이벤트만 반영 */
  events?: CrewChallengeEventRow[];
  today?: string;
}): ChallengeBoard {
  const { challenge } = input;
  const today = input.today ?? todayKstDateKey();
  const startDate = String(challenge.start_date).slice(0, 10);
  const endDate = String(challenge.end_date).slice(0, 10);
  const targetKm = Number(challenge.target_km ?? 0);
  const minDistanceKm = Number(challenge.min_distance_km ?? 0);
  const dailyCapRaw = challenge.daily_max_km;
  const dailyMaxKm =
    dailyCapRaw === null || dailyCapRaw === undefined || String(dailyCapRaw) === ""
      ? null
      : Number(dailyCapRaw) > 0
        ? Number(dailyCapRaw)
        : null;
  const scope = challenge.activity_scope === "outdoor" ? "outdoor" : "all";
  const mode: CrewChallengeMode = challenge.mode === "team" ? "team" : "individual";

  const teamById = new Map(input.teams.map((t) => [t.id, t]));
  const memberById = new Map(input.members.map((m) => [m.id, m]));

  // 특정 날짜 일일 상한 해제(깜짝 이벤트, 활성 상태만)
  const unlockedDates = new Set<string>();
  for (const ev of input.events ?? []) {
    if (ev.challenge_id !== challenge.id) continue;
    if (!ev.is_active) continue;
    if (!ev.unlock_daily_limit) continue;
    const d = ev.event_date ? String(ev.event_date).slice(0, 10) : "";
    if (isDateKey(d)) unlockedDates.add(d);
  }

  // KST 날짜별로 회원의 인정 거리를 합산 → daily_max_km 상한 적용(해제 날짜 제외)
  const dayKey = (memberId: string, date: string) => `${memberId}|${date}`;
  const kmByMemberDate = new Map<string, number>();
  const runsByMember = new Map<string, number>();
  for (const log of input.logs) {
    if (
      !isChallengeLogEligible(log, {
        start_date: startDate,
        end_date: endDate,
        min_distance_km: minDistanceKm,
        activity_scope: scope,
      })
    ) {
      continue;
    }
    if (!memberById.has(log.member_id)) continue;
    const km = Number(log.credited_km ?? 0);
    if (!Number.isFinite(km) || km <= 0) continue;
    const date = String(log.activity_date ?? "").slice(0, 10);
    const key = dayKey(log.member_id, date);
    kmByMemberDate.set(key, (kmByMemberDate.get(key) ?? 0) + km);
    runsByMember.set(log.member_id, (runsByMember.get(log.member_id) ?? 0) + 1);
  }
  const kmByMember = new Map<string, number>();
  for (const [key, rawDayKm] of kmByMemberDate.entries()) {
    const sep = key.indexOf("|");
    const memberId = key.slice(0, sep);
    const date = key.slice(sep + 1);
    const dayKm = dailyMaxKm !== null && !unlockedDates.has(date) ? Math.min(rawDayKm, dailyMaxKm) : rawDayKm;
    kmByMember.set(memberId, (kmByMember.get(memberId) ?? 0) + dayKm);
  }

  // 핸디캡(+km) / 패널티(-km) — 취소(revoked_at) 되지 않은 보정만 반영
  const allAdjustments = (input.adjustments ?? []).filter((a) => a.challenge_id === challenge.id);
  const memberAdjustment = new Map<string, number>();
  const teamAdjustment = new Map<string, number>();
  for (const adj of allAdjustments) {
    if (adj.revoked_at) continue;
    const km = Number(adj.km ?? 0);
    if (!Number.isFinite(km) || km === 0) continue;
    if (adj.target_type === "member" && adj.member_id) {
      if (!memberById.has(adj.member_id)) continue;
      memberAdjustment.set(adj.member_id, (memberAdjustment.get(adj.member_id) ?? 0) + km);
    } else if (adj.target_type === "team" && adj.team_id && mode === "team") {
      if (!teamById.has(adj.team_id)) continue;
      teamAdjustment.set(adj.team_id, (teamAdjustment.get(adj.team_id) ?? 0) + km);
    }
  }

  function progressPct(totalKm: number, target: number): number {
    if (!Number.isFinite(target) || target <= 0) return 0;
    return Math.max(0, Math.round((totalKm / target) * 100));
  }

  const baseRows: ChallengeMemberStanding[] = input.members.map((m) => {
    const logKm = kmByMember.get(m.id) ?? 0;
    const adjKm = round2(memberAdjustment.get(m.id) ?? 0);
    const totalKm = round2(Math.max(0, logKm + adjKm));
    const teamId = m.team_id ?? null;
    const team = teamId ? teamById.get(teamId) ?? null : null;
    return {
      memberId: m.id,
      name: m.name,
      avatarUrl: m.avatar_url ?? null,
      crewRole: m.crew_role ?? "member",
      teamId: team?.id ?? null,
      teamName: team?.name ?? null,
      teamColor: team?.color ?? null,
      totalKm,
      runCount: runsByMember.get(m.id) ?? 0,
      adjustmentKm: adjKm,
      progressPct: 0,
      rank: null,
    };
  });

  baseRows.sort((a, b) => b.totalKm - a.totalKm || b.runCount - a.runCount || a.name.localeCompare(b.name));

  // 팀전이면 팀별 집계(현재 팀 배정 기준) → 팀 목표 대비 진행률을 멤버 행에도 반영
  const teams: ChallengeTeamStanding[] = [];
  let unassignedCount = 0;

  if (mode === "team") {
    const teamRows: ChallengeTeamStanding[] = input.teams.map((team) => {
      const members = baseRows.filter((row) => row.teamId === team.id);
      const memberKmSum = members.reduce((sum, row) => sum + row.totalKm, 0);
      const memberAdjSum = members.reduce((sum, row) => sum + row.adjustmentKm, 0);
      const teamAdj = teamAdjustment.get(team.id) ?? 0;
      const totalKm = round2(Math.max(0, memberKmSum + teamAdj));
      const runCount = members.reduce((sum, row) => sum + row.runCount, 0);
      return {
        teamId: team.id,
        name: team.name,
        color: team.color,
        description: team.description?.trim() ? team.description.trim() : null,
        totalKm,
        avgPerMemberKm: members.length > 0 ? round2(totalKm / members.length) : 0,
        memberCount: members.length,
        runCount,
        adjustmentKm: round2(memberAdjSum + teamAdj),
        progressPct: progressPct(totalKm, targetKm),
        rank: null,
        contributors: members,
      };
    });
    teamRows.sort(
      (a, b) =>
        b.totalKm - a.totalKm ||
        b.avgPerMemberKm - a.avgPerMemberKm ||
        a.name.localeCompare(b.name),
    );
    let teamRank = 0;
    for (const row of teamRows) {
      if (row.totalKm > 0) {
        teamRank += 1;
        row.rank = teamRank;
      }
      teams.push(row);
    }
    const teamPctById = new Map(teamRows.map((t) => [t.teamId, t.progressPct]));
    const teamRankById = new Map(teamRows.map((t) => [t.teamId, t.rank]));
    for (const row of baseRows) {
      if (row.teamId) {
        row.progressPct = teamPctById.get(row.teamId) ?? 0;
        row.rank = teamRankById.get(row.teamId) ?? null;
      } else {
        row.progressPct = progressPct(row.totalKm, targetKm);
        unassignedCount += 1;
      }
    }
  } else {
    let memberRank = 0;
    for (const row of baseRows) {
      if (row.totalKm > 0) {
        memberRank += 1;
        row.rank = memberRank;
      }
      row.progressPct = progressPct(row.totalKm, targetKm);
    }
  }

  const totalKm = round2(baseRows.reduce((sum, row) => sum + row.totalKm, 0));
  const totalRuns = baseRows.reduce((sum, row) => sum + row.runCount, 0);
  const activeMemberCount = baseRows.filter((row) => row.totalKm > 0).length;

  let winner: ChallengeWinner = null;
  if (challenge.status === "ended") {
    if (mode === "team") {
      const top = teams.find((t) => t.totalKm > 0) ?? null;
      if (top) winner = { kind: "team", id: top.teamId, name: top.name, totalKm: top.totalKm, color: top.color };
    } else {
      const top = baseRows.find((r) => r.totalKm > 0) ?? null;
      if (top) winner = { kind: "individual", id: top.memberId, name: top.name, totalKm: top.totalKm, color: top.teamColor };
    }
  }

  const totalDays = Math.max(1, diffDateKeys(startDate, endDate) + 1);
  let periodPct = 100;
  let dayLabel: string;
  if (challenge.status === "ended") {
    dayLabel = "종료";
    periodPct = 100;
  } else if (today < startDate) {
    const d = diffDateKeys(today, startDate);
    dayLabel = `시작 D-${d}`;
    periodPct = 0;
  } else if (today > endDate) {
    dayLabel = "기간 종료";
    periodPct = 100;
  } else {
    const elapsed = Math.min(totalDays, diffDateKeys(startDate, today) + 1);
    periodPct = Math.max(0, Math.min(100, Math.round((elapsed / totalDays) * 100)));
    const left = diffDateKeys(today, endDate);
    dayLabel = left <= 0 ? "D-DAY" : `D-${left}`;
  }

  const adjustments: ChallengeAdjustmentView[] = allAdjustments
    .slice()
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .map((adj) => {
      const member = adj.member_id ? memberById.get(adj.member_id) ?? null : null;
      const team = adj.team_id ? teamById.get(adj.team_id) ?? null : null;
      const creator = adj.created_by ? memberById.get(adj.created_by) ?? null : null;
      const teamId = adj.target_type === "team" ? adj.team_id ?? null : member?.team_id ?? null;
      return {
        id: adj.id,
        targetType: adj.target_type,
        targetId: adj.target_type === "team" ? adj.team_id : adj.member_id,
        targetName: adj.target_type === "team" ? team?.name ?? "팀" : member?.name ?? "크루원",
        teamId,
        teamName: teamId ? teamById.get(teamId)?.name ?? null : null,
        km: Number(adj.km ?? 0),
        reason: adj.reason?.trim() ? adj.reason.trim() : null,
        createdByName: creator?.name ?? null,
        createdAtLabel: formatKoreanDate(String(adj.created_at).slice(0, 10)),
        revoked: Boolean(adj.revoked_at),
        revokedAtLabel: adj.revoked_at ? formatKoreanDate(String(adj.revoked_at).slice(0, 10)) : null,
      };
    });

  return {
    id: challenge.id,
    crewId: challenge.crew_id,
    title: challenge.title,
    mode,
    status: challenge.status,
    startDate,
    endDate,
    targetKm,
    minDistanceKm,
    dailyMaxKm,
    scope,
    rewardText: challenge.reward_text?.trim() ? challenge.reward_text.trim() : null,
    unlockedDates: Array.from(unlockedDates).sort(),
    periodLabel: `${formatKoreanDate(startDate)} ~ ${formatKoreanDate(endDate)}`,
    dayLabel,
    periodPct,
    totalKm,
    totalRuns,
    memberCount: baseRows.length,
    activeMemberCount,
    individual: baseRows,
    teams,
    unassignedCount,
    winner,
    endedAtLabel: challenge.ended_at ? formatKoreanDate(String(challenge.ended_at).slice(0, 10)) : null,
    createdAt: challenge.created_at,
    adjustments,
  };
}

export function toChallengeEventView(row: CrewChallengeEventRow): ChallengeEventView {
  return {
    id: row.id,
    challengeId: row.challenge_id,
    kind: row.kind === "gift" ? "gift" : "event",
    title: row.title,
    description: row.description?.trim() ? row.description.trim() : null,
    eventDate: row.event_date ? String(row.event_date).slice(0, 10) : null,
    unlockDailyLimit: Boolean(row.unlock_daily_limit),
    isActive: Boolean(row.is_active),
    createdAtLabel: formatKoreanDate(String(row.created_at).slice(0, 10)),
    endedAtLabel: row.ended_at ? formatKoreanDate(String(row.ended_at).slice(0, 10)) : null,
  };
}

/** 크루의 전체 챌린지 (진행 중 우선 → 최신 생성순) */
export async function getChallengesByCrew(crewId: string): Promise<CrewChallengeRow[]> {
  const db = getDb();
  const { data, error } = await db
    .from("crew_challenges")
    .select("*")
    .eq("crew_id", crewId)
    .order("created_at", { ascending: false });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    console.error("[challenges] getChallengesByCrew", error.message);
    return [];
  }
  const rows = (data as CrewChallengeRow[]) ?? [];
  return rows.sort((a, b) => {
    if (a.status !== b.status) return a.status === "active" ? -1 : 1;
    return String(b.created_at).localeCompare(String(a.created_at));
  });
}

/** 챌린지 집계용 마일리지 기록 — 크루의 집계 포함(mileage_counted) 기록 전체를 읽고 기간은 메모리에서 거른다 */
export async function getChallengeSourceLogs(crewId: string): Promise<ChallengeLogLite[]> {
  const db = getDb();
  const { data, error } = await db
    .from("crew_mileage_logs")
    .select("member_id, crew_id, activity_date, distance_km, credited_km, activity_type, mileage_counted, team_id")
    .eq("crew_id", crewId)
    .eq("mileage_counted", true)
    .order("activity_date", { ascending: false })
    .limit(5000);
  if (error) {
    console.error("[challenges] getChallengeSourceLogs", error.message);
    return [];
  }
  return (data as ChallengeLogLite[]) ?? [];
}

/** 크루의 챌린지 깜짝 이벤트·선물 (최신순) */
export async function getChallengeEventsByCrew(crewId: string): Promise<CrewChallengeEventRow[]> {
  const db = getDb();
  const { data, error } = await db
    .from("crew_challenge_events")
    .select("*")
    .eq("crew_id", crewId)
    .order("created_at", { ascending: false });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    console.error("[challenges] getChallengeEventsByCrew", error.message);
    return [];
  }
  return (data as CrewChallengeEventRow[]) ?? [];
}

/** 크루의 챌린지 핸디캡/패널티 보정 (최신순, 취소 이력 포함) */
export async function getChallengeAdjustmentsByCrew(crewId: string): Promise<CrewChallengeAdjustmentRow[]> {
  const db = getDb();
  const { data, error } = await db
    .from("crew_challenge_adjustments")
    .select("*")
    .eq("crew_id", crewId)
    .order("created_at", { ascending: false });
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    console.error("[challenges] getChallengeAdjustmentsByCrew", error.message);
    return [];
  }
  return (data as CrewChallengeAdjustmentRow[]) ?? [];
}
