"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { MemberAvatar } from "@/components/member-avatar";

export type AttendanceStatsRow = {
  id: string;
  name: string;
  role: string;
  avatarUrl: string | null;
  attended: number;
  total: number;
  rate: number;
  lastAttended: string | null;
};

export type AttendanceStatsProps = {
  baseUrl: string;
  mode: "month" | "quarter";
  periodKey: string;
  periodLabel: string;
  otherMode: "month" | "quarter";
  otherModeKey: string;
  prevKey: string;
  nextKey: string;
  canNext: boolean;
  regularRunCount: number;
  memberCount: number;
  avgRate: number;
  totalAttendance: number;
  topAttender: { name: string; count: number } | null;
  rows: AttendanceStatsRow[];
};

function roleLabel(role: string): string | null {
  if (role === "owner") return "크루장";
  if (role === "manager") return "운영진";
  return null;
}

/** 출석 통계 대시보드 (크루장·운영진 전용) — 월별/분기별 기간 이동 · KPI 4칸 · 크루원별 출석률 리스트 */
export function CrewAttendanceStats(props: AttendanceStatsProps) {
  const [sortBy, setSortBy] = useState<"rate" | "name">("rate");
  const {
    baseUrl,
    mode,
    periodKey,
    periodLabel,
    otherModeKey,
    prevKey,
    nextKey,
    canNext,
    regularRunCount,
    memberCount,
    avgRate,
    totalAttendance,
    topAttender,
    rows,
  } = props;

  const sortedRows = useMemo(() => {
    const list = [...rows];
    if (sortBy === "name") {
      list.sort((a, b) => a.name.localeCompare(b.name, "ko"));
    } else {
      list.sort(
        (a, b) =>
          b.rate - a.rate ||
          b.attended - a.attended ||
          a.name.localeCompare(b.name, "ko"),
      );
    }
    return list;
  }, [rows, sortBy]);

  const maxRate = Math.max(100, ...rows.map((r) => r.rate));
  const hrefFor = (m: "month" | "quarter", key: string) =>
    `${baseUrl}?tab=attendance&mode=${m}&att=${encodeURIComponent(key)}`;

  return (
    <section className="panel relative overflow-hidden p-4 sm:p-5" data-testid="attendance-stats-section">
      <div className="pointer-events-none absolute -left-16 -top-20 h-48 w-48 rounded-full bg-sky-100/70 blur-3xl" />
      <div className="relative">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[17px] font-extrabold tracking-tight text-slate-900 sm:text-[19px]">
              📊 출석 통계 대시보드
            </h2>
            <p className="mt-1 text-[11.5px] text-slate-500">
              크루장·운영진 전용 · 정기런 출석 인정 기록 기준 · 기간별 누가 몇 회 출석했는지 한눈에
            </p>
          </div>
          {/* 기간 모드 토글 — 월별 / 분기별 */}
          <div
            className="inline-flex rounded-xl border border-sky-100 bg-sky-50/60 p-0.5"
            role="tablist"
            aria-label="출석 통계 기간 모드"
            data-testid="attendance-mode-toggle"
          >
            <Link
              href={hrefFor("month", mode === "month" ? periodKey : otherModeKey)}
              data-testid="attendance-mode-month"
              aria-current={mode === "month" ? "page" : undefined}
              className={`inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-extrabold transition-colors ${
                mode === "month" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:text-blue-700"
              }`}
            >
              월별
            </Link>
            <Link
              href={hrefFor("quarter", mode === "quarter" ? periodKey : otherModeKey)}
              data-testid="attendance-mode-quarter"
              aria-current={mode === "quarter" ? "page" : undefined}
              className={`inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-extrabold transition-colors ${
                mode === "quarter" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:text-blue-700"
              }`}
            >
              분기별
            </Link>
          </div>
        </div>

        {/* 기간 이동 ‹ 2026년 12월 › */}
        <div className="mt-3 flex items-center justify-between gap-2" data-testid="attendance-period-nav">
          <div className="flex items-center gap-1">
            <Link
              href={hrefFor(mode, prevKey)}
              data-testid="attendance-period-prev"
              aria-label="이전 기간"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 bg-white text-[12px] font-extrabold text-slate-600 hover:border-sky-300 hover:text-blue-700"
            >
              ‹
            </Link>
            <span
              data-testid="attendance-period-label"
              className="inline-flex h-8 min-w-[124px] items-center justify-center rounded-lg border border-sky-100 bg-sky-50 px-3 text-[12.5px] font-extrabold tabular-nums text-slate-800"
            >
              {periodLabel}
            </span>
            {canNext ? (
              <Link
                href={hrefFor(mode, nextKey)}
                data-testid="attendance-period-next"
                aria-label="다음 기간"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 bg-white text-[12px] font-extrabold text-slate-600 hover:border-sky-300 hover:text-blue-700"
              >
                ›
              </Link>
            ) : (
              <span
                aria-hidden="true"
                data-testid="attendance-period-next-disabled"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-50 bg-slate-50 text-[12px] font-extrabold text-slate-300"
              >
                ›
              </span>
            )}
          </div>
          <span className="text-[10.5px] font-semibold text-slate-400">
            {mode === "month" ? "월별" : "분기별"} · {regularRunCount}회 정기런 · 크루원 {memberCount}명
          </span>
        </div>

        {/* KPI 4칸 */}
        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4" data-testid="attendance-kpi-grid">
          <div className="min-w-0 rounded-xl border border-sky-100 bg-white/90 px-2.5 py-2.5 text-center" data-testid="attendance-kpi-runs">
            <div className="text-[10px] font-bold text-slate-500">🏃 정기런 횟수</div>
            <div className="mt-1 text-[18px] leading-none font-extrabold tabular-nums text-slate-900">
              {regularRunCount}
              <span className="ml-0.5 text-[11px] font-bold text-slate-500">회</span>
            </div>
          </div>
          <div className="min-w-0 rounded-xl border border-sky-100 bg-white/90 px-2.5 py-2.5 text-center" data-testid="attendance-kpi-rate">
            <div className="text-[10px] font-bold text-slate-500">📈 평균 출석률</div>
            <div className="mt-1 text-[18px] leading-none font-extrabold tabular-nums text-blue-600">
              {avgRate}
              <span className="ml-0.5 text-[11px] font-bold text-slate-500">%</span>
            </div>
          </div>
          <div className="min-w-0 rounded-xl border border-sky-100 bg-white/90 px-2.5 py-2.5 text-center" data-testid="attendance-kpi-total">
            <div className="text-[10px] font-bold text-slate-500">✅ 총 출석 인원</div>
            <div className="mt-1 text-[18px] leading-none font-extrabold tabular-nums text-emerald-600">
              {totalAttendance}
              <span className="ml-0.5 text-[11px] font-bold text-slate-500">회</span>
            </div>
          </div>
          <div className="min-w-0 rounded-xl border border-amber-100 bg-amber-50/50 px-2.5 py-2.5 text-center" data-testid="attendance-kpi-top">
            <div className="text-[10px] font-bold text-slate-500">👑 최다 출석자</div>
            <div className="mt-1 truncate text-[14px] leading-none font-extrabold text-amber-800">
              {topAttender ? `${topAttender.name}` : "-"}
            </div>
            <div className="mt-1 text-[9.5px] font-bold text-amber-600">
              {topAttender ? `${topAttender.count}회 출석` : "아직 기록 없음"}
            </div>
          </div>
        </div>

        {regularRunCount === 0 ? (
          <div
            data-testid="attendance-stats-empty"
            className="mt-4 rounded-xl border border-dashed border-sky-200 bg-sky-50/40 px-3 py-8 text-center text-[12.5px] font-semibold text-slate-500"
          >
            아직 이 기간에 등록된 정기런이 없어요.
          </div>
        ) : (
          <>
            <div className="mt-4 flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-extrabold text-slate-800">
                크루원별 출석 현황 <span className="font-bold text-slate-400">({rows.length}명)</span>
              </h3>
              <div className="inline-flex rounded-lg border border-sky-100 bg-white p-0.5 text-[11px] font-extrabold" data-testid="attendance-sort-toggle">
                <button
                  type="button"
                  data-testid="attendance-sort-rate"
                  aria-pressed={sortBy === "rate"}
                  onClick={() => setSortBy("rate")}
                  className={`rounded-md px-2 py-1 transition-colors ${
                    sortBy === "rate" ? "bg-blue-600 text-white" : "text-slate-500 hover:text-blue-700"
                  }`}
                >
                  출석률순
                </button>
                <button
                  type="button"
                  data-testid="attendance-sort-name"
                  aria-pressed={sortBy === "name"}
                  onClick={() => setSortBy("name")}
                  className={`rounded-md px-2 py-1 transition-colors ${
                    sortBy === "name" ? "bg-blue-600 text-white" : "text-slate-500 hover:text-blue-700"
                  }`}
                >
                  이름순
                </button>
              </div>
            </div>

            <ol className="mt-2.5 space-y-1.5" data-testid="attendance-stats-list">
              {sortedRows.map((r, idx) => {
                const role = roleLabel(r.role);
                const barPct = Math.min(100, Math.max(0, Math.round((r.rate / maxRate) * 100)));
                return (
                  <li
                    key={r.id}
                    data-testid={`attendance-row-${r.id}`}
                    data-rate={r.rate}
                    data-attended={r.attended}
                    className="rounded-2xl border border-sky-100 bg-white px-2.5 py-2 transition-colors hover:border-sky-200"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 shrink-0 text-center text-[12px] font-extrabold tabular-nums text-slate-400">
                        {idx + 1}
                      </span>
                      <MemberAvatar name={r.name} avatarUrl={r.avatarUrl} size={34} ring={false} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1">
                          <span className="truncate text-[13px] font-extrabold text-slate-900">{r.name}</span>
                          {role ? (
                            <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-700">
                              {role}
                            </span>
                          ) : null}
                          {topAttender && r.attended === topAttender.count && r.attended > 0 ? (
                            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-extrabold text-amber-800">
                              👑 최다
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-1 flex items-center gap-2">
                          <span className="block h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-sky-50">
                            <span
                              className="block h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400"
                              style={{ width: `${barPct}%` }}
                            />
                          </span>
                          <span className="shrink-0 text-[10px] font-semibold text-slate-400 tabular-nums">
                            {r.lastAttended ? `최근 참석 ${r.lastAttended.slice(5).replace("-", "/")}` : "최근 참석 -"}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-right whitespace-nowrap">
                        <span className="block text-[12.5px] font-extrabold text-slate-900 tabular-nums">
                          {r.attended}
                          <span className="text-[10.5px] font-bold text-slate-400"> / {r.total}회</span>
                        </span>
                        <span className="mt-0.5 block text-[13px] leading-none font-extrabold text-blue-600 tabular-nums">
                          {r.rate}%
                        </span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
            <p className="mt-3 text-center text-[10.5px] text-slate-400">
              출석률 = 출석 인정 횟수 ÷ 이 기간 정기런 횟수 · 정기런 일정은 주간 훈련표에서 등록·수정
            </p>
          </>
        )}
      </div>
    </section>
  );
}
