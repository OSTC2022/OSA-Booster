/**
 * 크루원(CrewOne) — 크루방 캘린더 공개 공유 링크(로그인 없이 보기)
 *  · crew_calendar_shares : 크루당 1개의 추측 불가능한 난수 토큰(054 migration)
 *  · 공개 주소: /cal/{token} — 크루 일정(제목·종류·날짜·시간·장소·메모·반복·정기런) + 정기런만 공개
 *    (작성자 이름 · 크루원 이름 · 대회 참가자 명단 같은 개인정보는 내려 주지 않는다)
 *  · rsvp_enabled(056 migration) : 공개 캘린더에서 비로그인 간편 참여 체크(이름만)를 받을지 — 기본 켜짐
 *  · 서버 전용(service role) — crew_calendar_shares 는 RLS 전면 차단
 */
import { randomBytes } from "crypto";

import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export type CrewCalendarShareInfo = {
  token: string;
  path: string;
  createdAt: string;
  /** 공개 캘린더 비로그인 참여 체크 받기 (기본 true) */
  rsvpEnabled: boolean;
};

export function calendarSharePath(token: string): string {
  return `/cal/${token}`;
}

export function isCalendarShareToken(value: string | null | undefined): value is string {
  return Boolean(value && /^[A-Za-z0-9_-]{16,80}$/.test(value));
}

type ShareRow = { token: string; created_at: string; rsvp_enabled?: boolean | null };

function toShareInfo(row: ShareRow): CrewCalendarShareInfo {
  return {
    token: row.token,
    path: calendarSharePath(row.token),
    createdAt: row.created_at,
    rsvpEnabled: row.rsvp_enabled !== false,
  };
}

const SHARE_COLUMNS = "token, created_at, rsvp_enabled";

/** 현재 크루의 공유 토큰(없으면 null) */
export async function getCrewCalendarShare(crewId: string): Promise<CrewCalendarShareInfo | null> {
  try {
    const db = getDb();
    const { data, error } = await db
      .from("crew_calendar_shares")
      .select(SHARE_COLUMNS)
      .eq("crew_id", crewId)
      .maybeSingle();
    if (error) {
      console.error("[calendar-share] get", error.message);
      return null;
    }
    if (!data) return null;
    return toShareInfo(data as ShareRow);
  } catch (error) {
    console.error("[calendar-share] get", error instanceof Error ? error.message : error);
    return null;
  }
}

/** 공유 토큰이 없으면 새로 만들어 돌려준다(있으면 그대로 재사용 — 기존 링크 유지) */
export async function ensureCrewCalendarShare(
  crewId: string,
  createdBy: string | null,
): Promise<CrewCalendarShareInfo | null> {
  const existing = await getCrewCalendarShare(crewId);
  if (existing) return existing;
  try {
    const db = getDb();
    const token = randomBytes(18).toString("base64url"); // 24자 URL-safe 난수
    const { data, error } = await db
      .from("crew_calendar_shares")
      .insert({ crew_id: crewId, token, created_by: createdBy })
      .select(SHARE_COLUMNS)
      .maybeSingle();
    if (error || !data) {
      // 동시에 두 요청이 만들었으면 이미 저장된 토큰을 다시 읽는다
      if (error?.code === "23505") return getCrewCalendarShare(crewId);
      console.error("[calendar-share] ensure", error?.message);
      return null;
    }
    return toShareInfo(data as ShareRow);
  } catch (error) {
    console.error("[calendar-share] ensure", error instanceof Error ? error.message : error);
    return null;
  }
}

/** 공개 캘린더 참여 체크 받기 켜기/끄기 — 크루장·운영진·플랫폼 관리자만 (라우트에서 검증) */
export async function setCrewCalendarRsvpEnabled(
  crewId: string,
  rsvpEnabled: boolean,
): Promise<CrewCalendarShareInfo | null | "not_found"> {
  try {
    const db = getDb();
    const { data, error } = await db
      .from("crew_calendar_shares")
      .update({ rsvp_enabled: rsvpEnabled, updated_at: new Date().toISOString() })
      .eq("crew_id", crewId)
      .select(SHARE_COLUMNS)
      .maybeSingle();
    if (error) {
      console.error("[calendar-share] rsvp toggle", error.message);
      return null;
    }
    if (!data) return "not_found";
    return toShareInfo(data as ShareRow);
  } catch (error) {
    console.error("[calendar-share] rsvp toggle", error instanceof Error ? error.message : error);
    return null;
  }
}

/** 공유 끄기 — 토큰 삭제(이전에 복사된 링크는 즉시 열리지 않는다) */
export async function revokeCrewCalendarShare(crewId: string): Promise<boolean> {
  try {
    const db = getDb();
    const { error } = await db.from("crew_calendar_shares").delete().eq("crew_id", crewId);
    if (error) {
      console.error("[calendar-share] revoke", error.message);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[calendar-share] revoke", error instanceof Error ? error.message : error);
    return false;
  }
}

/** 공개 토큰으로 크루 찾기 — 없거나 형식이 이상하면 null */
export async function resolveCrewCalendarShareByToken(
  token: string,
): Promise<{ crew: CrewRow; share: CrewCalendarShareInfo } | null> {
  if (!isCalendarShareToken(token)) return null;
  try {
    const db = getDb();
    const { data, error } = await db
      .from("crew_calendar_shares")
      .select(`${SHARE_COLUMNS}, crew:crews(*)`)
      .eq("token", token)
      .maybeSingle();
    if (error) {
      console.error("[calendar-share] resolve", error.message);
      return null;
    }
    if (!data) return null;
    const row = data as unknown as ShareRow & { crew: CrewRow | CrewRow[] | null };
    const crew = Array.isArray(row.crew) ? row.crew[0] ?? null : row.crew;
    if (!crew) return null;
    return { crew, share: toShareInfo(row) };
  } catch (error) {
    console.error("[calendar-share] resolve", error instanceof Error ? error.message : error);
    return null;
  }
}
