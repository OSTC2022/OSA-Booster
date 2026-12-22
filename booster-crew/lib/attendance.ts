/**
 * 출석체크 탭 — 월별/분기별 기간 계산 (KST 날짜 키 기준, 순수 함수)
 */
export type AttendanceMode = "month" | "quarter";

export type AttendancePeriod = {
  mode: AttendanceMode;
  /** 정규화된 기간 키 — 월별 YYYY-MM · 분기별 YYYY-Qn */
  key: string;
  label: string;
  /** 기간 시작일 (YYYY-MM-DD) */
  start: string;
  /** 기간 종료일 (YYYY-MM-DD) */
  end: string;
  prevKey: string;
  nextKey: string;
  canNext: boolean;
  /** 기간 모드를 바꿀 때 이어서 볼 기간 키 (월→그 달의 분기, 분기→분기 중간 달) */
  otherModeKey: string;
  year: number;
  month?: number;
  quarter?: number;
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function monthRange(year: number, month: number): { start: string; end: string } {
  return {
    start: `${year}-${pad2(month)}-01`,
    end: `${year}-${pad2(month)}-${pad2(lastDayOfMonth(year, month))}`,
  };
}

function quarterOfMonth(month: number): number {
  return Math.floor((month - 1) / 3) + 1;
}

function quarterRange(year: number, quarter: number): { start: string; end: string } {
  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = quarter * 3;
  return {
    start: `${year}-${pad2(startMonth)}-01`,
    end: `${year}-${pad2(endMonth)}-${pad2(lastDayOfMonth(year, endMonth))}`,
  };
}

function quarterKey(year: number, quarter: number): string {
  return `${year}-Q${quarter}`;
}

function currentMonthKey(todayKey: string): string {
  return todayKey.slice(0, 7);
}

function currentQuarterKey(todayKey: string): string {
  const [y, m] = todayKey.split("-").map(Number);
  return quarterKey(y, quarterOfMonth(m));
}

export function resolveAttendancePeriod(
  modeInput: string | undefined,
  rawKey: string | undefined,
  todayKey: string,
): AttendancePeriod {
  const mode: AttendanceMode = modeInput === "quarter" ? "quarter" : "month";
  const currentMonth = currentMonthKey(todayKey);
  const currentQuarter = currentQuarterKey(todayKey);

  if (mode === "quarter") {
    const m = (rawKey ?? "").match(/^(\d{4})-Q([1-4])$/);
    const key = m ? `${m[1]}-Q${m[2]}` : currentQuarter;
    const [yStr, qStr] = key.split("-Q");
    const year = Number(yStr);
    const quarter = Number(qStr);
    const { start, end } = quarterRange(year, quarter);
    const prevYear = quarter === 1 ? year - 1 : year;
    const prevQuarter = quarter === 1 ? 4 : quarter - 1;
    const nextYear = quarter === 4 ? year + 1 : year;
    const nextQuarter = quarter === 4 ? 1 : quarter + 1;
    const nextKey = quarterKey(nextYear, nextQuarter);
    const startMonth = (quarter - 1) * 3 + 1;
    return {
      mode,
      key,
      label: `${year}년 ${quarter}분기`,
      start,
      end,
      prevKey: quarterKey(prevYear, prevQuarter),
      nextKey,
      canNext: nextKey <= currentQuarter,
      otherModeKey: `${year}-${pad2(startMonth + 1)}`,
      year,
      quarter,
    };
  }

  const m = (rawKey ?? "").match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  const key = m ? `${m[1]}-${m[2]}` : currentMonth;
  const [yStr, mStr] = key.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const { start, end } = monthRange(year, month);
  const prevDate = new Date(Date.UTC(year, month - 2, 1));
  const nextDate = new Date(Date.UTC(year, month, 1));
  const prevKey = `${prevDate.getUTCFullYear()}-${pad2(prevDate.getUTCMonth() + 1)}`;
  const nextKey = `${nextDate.getUTCFullYear()}-${pad2(nextDate.getUTCMonth() + 1)}`;
  return {
    mode,
    key,
    label: `${year}년 ${month}월`,
    start,
    end,
    prevKey,
    nextKey,
    canNext: nextKey <= currentMonth,
    otherModeKey: quarterKey(year, quarterOfMonth(month)),
    year,
    month,
  };
}

export function isDateKeyInRange(dateKey: string, start: string, end: string): boolean {
  const d = (dateKey ?? "").slice(0, 10);
  return d >= start && d <= end;
}

/** 탭에서 쓰는 짧은 날짜 라벨 — 예) 12/22 (화) */
export function attendanceDateLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wk = ["일", "월", "화", "수", "목", "금", "토"][dt.getUTCDay()];
  return `${m}/${d} (${wk})`;
}
