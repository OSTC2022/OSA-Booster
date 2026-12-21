import { addDaysToDateKey, isoToKstDateKey } from "@/lib/kst";
import type { CrewSeasonRow } from "@/lib/types";

export type SeasonPhase = "scheduled" | "active" | "ended";

export const SEASON_PHASE_LABEL: Record<SeasonPhase, string> = {
  scheduled: "시작 전",
  active: "진행 중",
  ended: "종료",
};

export type SeasonWindowSource = Pick<CrewSeasonRow, "start_date" | "end_date"> & {
  starts_at?: string | null;
  ends_at?: string | null;
  status?: string | null;
  is_active?: boolean;
};

/** 시즌의 시작/종료 시각(UTC Date). 예전 행(starts_at 없음)은 start_date/end_date 로 계산한다. */
export function seasonWindow(season: SeasonWindowSource): { startsAt: Date; endsAt: Date } {
  const startIso = season.starts_at && !Number.isNaN(new Date(season.starts_at).getTime())
    ? season.starts_at
    : `${season.start_date}T00:00:00+09:00`;
  const endIso = season.ends_at && !Number.isNaN(new Date(season.ends_at).getTime())
    ? season.ends_at
    : `${addDaysToDateKey(season.end_date, 1)}T00:00:00+09:00`;
  const startsAt = new Date(startIso);
  let endsAt = new Date(endIso);
  if (endsAt.getTime() <= startsAt.getTime()) {
    endsAt = new Date(startsAt.getTime() + 86_400_000);
  }
  return { startsAt, endsAt };
}

/**
 * 시즌 단계 — 시각(starts_at/ends_at)으로 판정한다.
 *  · starts_at <= now < ends_at 이면 active (예약 시각이 되면 자동 시작, 지나면 자동 종료)
 *  · is_active=false 로 꺼 둔 시즌은 ended.
 */
export function seasonPhase(season: SeasonWindowSource, now: Date = new Date()): SeasonPhase {
  if (season.is_active === false) return "ended";
  const { startsAt, endsAt } = seasonWindow(season);
  const t = now.getTime();
  if (t < startsAt.getTime()) return "scheduled";
  if (t >= endsAt.getTime()) return "ended";
  return "active";
}

function kstTimeKey(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${hour}:${get("minute")}:${get("second")}`;
}

/**
 * 시즌 집계에 포함되는 KST 날짜 범위 [startKey, endKey] (activity_date 기준, 양끝 포함).
 * ends_at 이 KST 자정(00:00:00)이면 그 전날을 마지막 날로 본다. (예: 2027-01-01 00:00 → 2026-12-31)
 */
export function seasonDateKeys(season: SeasonWindowSource): { startKey: string; endKey: string } {
  const { startsAt, endsAt } = seasonWindow(season);
  const startKey = isoToKstDateKey(startsAt.toISOString()) ?? season.start_date;
  const endDateKey = isoToKstDateKey(endsAt.toISOString()) ?? season.end_date;
  const endKey = kstTimeKey(endsAt) === "00:00:00" ? addDaysToDateKey(endDateKey, -1) : endDateKey;
  return { startKey, endKey: endKey < startKey ? startKey : endKey };
}

/** 시즌 기간에서 start_date/end_date(DB DATE 컬럼, 화면 표시용)를 다시 계산한다 */
export function seasonDateColumns(startsAt: Date, endsAt: Date): { startDate: string; endDate: string } {
  const startDate = isoToKstDateKey(startsAt.toISOString()) ?? "";
  const endKey = seasonDateKeys({
    start_date: startDate,
    end_date: startDate,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
  }).endKey;
  return { startDate, endDate: endKey };
}

/**
 * 관리자 입력(datetime-local "YYYY-MM-DDTHH:mm" = KST 현지시각, 또는 오프셋 포함 ISO)을 Date 로.
 * 잘못된 날짜(2월 31일 등)는 null.
 */
export function parseSeasonDateTimeInput(value: unknown): Date | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(raw)) {
    const withSeconds = raw.length === 16 ? `${raw}:00` : raw;
    const d = new Date(`${withSeconds}+09:00`);
    if (Number.isNaN(d.getTime())) return null;
    // 2026-02-31 처럼 자동 보정되는 날짜는 거부
    if (isoToKstDateKey(d.toISOString()) !== raw.slice(0, 10)) return null;
    const hh = Number(raw.slice(11, 13));
    const mm = Number(raw.slice(14, 16));
    if (hh > 23 || mm > 59) return null;
    return d;
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** datetime-local input 값을 위한 KST 현지시각 문자열 "YYYY-MM-DDTHH:mm" */
export function toKstLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

/** "N일 HH:MM:SS" 형태의 남은 시간 문자열 (초 단위) */
export function formatRemaining(ms: number): { days: number; hours: number; minutes: number; seconds: number } {
  const clamped = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(clamped / 86_400);
  const hours = Math.floor((clamped % 86_400) / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return { days, hours, minutes, seconds };
}
