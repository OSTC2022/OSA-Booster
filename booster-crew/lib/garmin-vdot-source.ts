import type { SupabaseClient } from "@supabase/supabase-js";

import { isoToKstDateKey } from "@/lib/kst";
import type { GarminTrainingLog } from "@/lib/training-vdot";

/**
 * VDOT·훈련 페이스 산출용 가민 러닝 기록 수집.
 *
 *  · 마일리지(오늘/이번 달/시즌/랭킹)는 기존처럼 가민 연동 시점(connected_at) 이후 기록만 집계한다.
 *  · VDOT는 "연동 시점" 제한을 두지 않고, 해당 회원이 연동한 가민 계정의 기존 러닝 기록을 그대로 활용한다.
 *    1) crew_garmin_connections.garmin_user_id가 있으면 그 계정의 가민 기록
 *    2) 크루허브 가민 연동이 없어도, 같은 이메일·전화번호로 원스텝(OneStep-Coach) 회원과 일치하면
 *       원스텝 garmin_connections / garmin_activities / running_league_mileage_logs(가민 가져오기)의 기록
 *    3) crew_mileage_logs(source = garmin)에 쌓인 과거·연동 전 훈련 기록(mileage_counted=false 포함)
 *
 *  ※ 읽기 전용 — 원스텝 테이블은 조회만 하고 절대 수정하지 않는다. 마일리지 집계에는 쓰지 않는다.
 */

type CrewMemberLite = {
  id: string;
  email?: string | null;
  phone?: string | null;
  name?: string | null;
};

type GarminActivityRow = {
  activity_type: string | null;
  start_time_utc: string | null;
  duration_seconds: number | null;
  distance_meters: number | string | null;
};

type CrewGarminLogRow = {
  activity_date: string;
  distance_km: number | string | null;
  duration_seconds: number | null;
  activity_type: string | null;
};

type OneStepMileageRow = {
  logged_at: string;
  distance_km: number | string | null;
  duration: string | null;
  activity_type: string | null;
  external_activity_id: string | null;
  notes: string | null;
};

export type VdotGarminSource = {
  logs: GarminTrainingLog[];
  viaCrew: boolean;
  viaOneStep: boolean;
  oneStepMemberId: string | null;
  garminUserIds: string[];
};

function normalizeDigits(value: string | null | undefined): string {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (digits.startsWith("82") && digits.length >= 12) digits = `0${digits.slice(2)}`;
  return digits;
}

function parseDurationText(value: string | null | undefined): number | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const parts = raw.split(":").map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
  return null;
}

function activityTypeFromNotes(notes: string | null | undefined, fallback: string | null): string | null {
  if (fallback) return fallback;
  const text = String(notes ?? "");
  if (/트레드밀|TREADMILL/i.test(text)) return "TREADMILL_RUNNING";
  if (/트레일|TRAIL/i.test(text)) return "TRAIL_RUNNING";
  if (/트랙|TRACK/i.test(text)) return "TRACK_RUNNING";
  if (/러닝|달리기|RUNNING/i.test(text)) return "RUNNING";
  return null;
}

function logKey(log: GarminTrainingLog): string {
  return `${String(log.activity_date).slice(0, 10)}|${Math.round(Number(log.distance_km ?? 0) * 100)}|${Math.round(Number(log.duration_seconds ?? 0))}`;
}

async function findOneStepMemberIds(db: SupabaseClient, member: CrewMemberLite): Promise<string[]> {
  const ids = new Set<string>();
  const email = String(member.email ?? "").trim();
  if (email) {
    const { data: profiles, error: profileError } = await db
      .from("profiles")
      .select("id, email")
      .ilike("email", email)
      .limit(5);
    if (profileError) {
      console.warn("[vdot-source] profiles lookup failed", profileError.message);
    } else {
      const profileIds = ((profiles as { id: string }[]) ?? []).map((p) => p.id).filter(Boolean);
      if (profileIds.length > 0) {
        const { data: members, error: memberError } = await db
          .from("members")
          .select("id, user_id, auth_user_id")
          .or(`user_id.in.(${profileIds.join(",")}),auth_user_id.in.(${profileIds.join(",")})`)
          .limit(20);
        if (memberError) {
          console.warn("[vdot-source] members lookup failed", memberError.message);
        } else {
          for (const row of (members as { id: string }[]) ?? []) {
            if (row.id) ids.add(row.id);
          }
        }
      }
    }
  }

  // 이메일이 없거나 일치하는 원스텝 회원이 없으면 이름 + 전화번호(숫자만 비교)로 보조 매칭
  const phoneDigits = normalizeDigits(member.phone);
  if (ids.size === 0 && phoneDigits.length >= 10 && member.name) {
    const { data: candidates, error } = await db
      .from("members")
      .select("id, name, phone")
      .eq("name", member.name)
      .not("phone", "is", null)
      .limit(30);
    if (error) {
      console.warn("[vdot-source] members phone lookup failed", error.message);
    } else {
      for (const row of (candidates as { id: string; phone: string | null }[]) ?? []) {
        if (normalizeDigits(row.phone) === phoneDigits) ids.add(row.id);
      }
    }
  }
  return Array.from(ids);
}

/**
 * 회원의 VDOT 산출용 가민 러닝 기록을 모은다.
 * 최근 90일 우선 / 1.5km 폴백 / 전체 기간 1km 폴백 판단은 computeVdotTrainingSummary 에서 하므로
 * 여기서는 기간 제한 없이 기록을 모은다.
 */
export async function loadVdotGarminLogs(
  db: SupabaseClient,
  member: CrewMemberLite,
  options: { crewGarminUserId?: string | null } = {},
): Promise<VdotGarminSource> {
  const garminUserIds = new Set<string>();
  if (options.crewGarminUserId) garminUserIds.add(options.crewGarminUserId.trim());

  const oneStepMemberIds = await findOneStepMemberIds(db, member);
  if (oneStepMemberIds.length > 0) {
    const { data: conns, error: connError } = await db
      .from("garmin_connections")
      .select("member_id, garmin_user_id")
      .in("member_id", oneStepMemberIds);
    if (connError) {
      console.warn("[vdot-source] garmin_connections lookup failed", connError.message);
    } else {
      for (const row of (conns as { garmin_user_id: string | null }[]) ?? []) {
        if (row.garmin_user_id) garminUserIds.add(row.garmin_user_id);
      }
    }
  }

  const logs: GarminTrainingLog[] = [];
  const seen = new Set<string>();

  function pushLog(log: GarminTrainingLog) {
    const date = String(log.activity_date ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const km = Number(log.distance_km ?? 0);
    const sec = Number(log.duration_seconds ?? 0);
    if (!Number.isFinite(km) || km <= 0 || !Number.isFinite(sec) || sec <= 0) return;
    const normalized: GarminTrainingLog = {
      activity_date: date,
      distance_km: km,
      duration_seconds: Math.round(sec),
      activity_type: log.activity_type ?? null,
    };
    const key = logKey(normalized);
    if (seen.has(key)) return;
    seen.add(key);
    logs.push(normalized);
  }

  const garminIds = Array.from(garminUserIds);
  // 1) 원스텝 garmin_activities — 가민 웹훅으로 적재된 실제 가민 활동 (연동 시점 무관)
  if (garminIds.length > 0 || oneStepMemberIds.length > 0) {
    const filters: string[] = [];
    if (garminIds.length > 0) filters.push(`garmin_user_id.in.(${garminIds.join(",")})`);
    if (oneStepMemberIds.length > 0) filters.push(`member_id.in.(${oneStepMemberIds.join(",")})`);
    const { data, error } = await db
      .from("garmin_activities")
      .select("activity_type, start_time_utc, duration_seconds, distance_meters")
      .or(filters.join(","))
      .order("start_time_utc", { ascending: false })
      .limit(500);
    if (error) {
      console.warn("[vdot-source] garmin_activities lookup failed", error.message);
    } else {
      for (const row of (data as GarminActivityRow[]) ?? []) {
        const date = isoToKstDateKey(row.start_time_utc);
        if (!date) continue;
        pushLog({
          activity_date: date,
          distance_km: Number(row.distance_meters ?? 0) / 1000,
          duration_seconds: row.duration_seconds,
          activity_type: row.activity_type,
        });
      }
    }
  }

  // 2) crew_mileage_logs 중 가민 기록(연동 전 훈련 분석용 mileage_counted=false 포함)
  {
    const { data, error } = await db
      .from("crew_mileage_logs")
      .select("activity_date, distance_km, duration_seconds, activity_type")
      .eq("member_id", member.id)
      .eq("source", "garmin")
      .order("activity_date", { ascending: false })
      .limit(300);
    if (error) {
      console.warn("[vdot-source] crew_mileage_logs lookup failed", error.message);
    } else {
      for (const row of (data as CrewGarminLogRow[]) ?? []) {
        pushLog({
          activity_date: row.activity_date,
          distance_km: row.distance_km,
          duration_seconds: row.duration_seconds,
          activity_type: row.activity_type,
        });
      }
    }
  }

  // 3) 원스텝 이겨라 마일리지 중 가민에서 가져온 기록(시간·거리 포함)
  if (oneStepMemberIds.length > 0) {
    const { data, error } = await db
      .from("running_league_mileage_logs")
      .select("logged_at, distance_km, duration, activity_type, external_activity_id, notes")
      .in("member_id", oneStepMemberIds)
      .not("external_activity_id", "is", null)
      .not("duration", "is", null)
      .order("logged_at", { ascending: false })
      .limit(300);
    if (error) {
      console.warn("[vdot-source] running_league_mileage_logs lookup failed", error.message);
    } else {
      for (const row of (data as OneStepMileageRow[]) ?? []) {
        const sec = parseDurationText(row.duration);
        if (!sec) continue;
        pushLog({
          activity_date: row.logged_at,
          distance_km: row.distance_km,
          duration_seconds: sec,
          activity_type: activityTypeFromNotes(row.notes, row.activity_type),
        });
      }
    }
  }

  logs.sort((a, b) => String(b.activity_date).localeCompare(String(a.activity_date)));

  return {
    logs,
    viaCrew: Boolean(options.crewGarminUserId),
    viaOneStep: oneStepMemberIds.length > 0,
    oneStepMemberId: oneStepMemberIds[0] ?? null,
    garminUserIds: garminIds,
  };
}
