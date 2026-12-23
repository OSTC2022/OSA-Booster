"use client";

import { checkpointOptions, type LiveRunner, type RunnerProjection } from "@/lib/live-tracking";

/**
 * GPX 코스가 없을 때의 코스 진행 레일 — 구간 눈금(5K·10K·…·골인) 위에
 * 러너별 진행 바(0km → 완주), 실측 통과 지점, 현재 예상 위치 핀을 표시한다.
 */
export default function LiveCourseRail({
  distanceKm,
  runners,
  projections,
  selectedRunnerId,
  onSelectRunner,
}: {
  distanceKm: number;
  runners: LiveRunner[];
  projections: Record<string, RunnerProjection>;
  selectedRunnerId?: string | null;
  onSelectRunner?: (runnerId: string) => void;
}) {
  const ticks = checkpointOptions(distanceKm);
  const pct = (km: number) => Math.max(0, Math.min(100, (km / distanceKm) * 100));
  const clampPin = (km: number) => Math.max(2.5, Math.min(97.5, pct(km)));

  return (
    <div className="px-4 pt-3.5 pb-4 sm:px-5 sm:pt-4 sm:pb-5" data-testid="live-course-rail">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-extrabold tracking-wide text-slate-500">코스 진행 레일</div>
        <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full border-2 border-white bg-blue-600 shadow-[0_0_0_1px_#93c5fd]" />
            실측 통과
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-600 ring-2 ring-white" />
            예상 위치
          </span>
        </div>
      </div>

      <div className="mt-3 space-y-1.5">
        {runners.length === 0 ? (
          <div className="flex h-16 items-center justify-center rounded-xl border border-dashed border-sky-200 bg-sky-50/40 text-[12px] font-semibold text-slate-400">
            러너를 등록하면 코스 위에 예상 위치가 표시돼요
          </div>
        ) : null}
        {runners.map((runner) => {
          const proj = projections[runner.id];
          if (!proj) return null;
          const pinPct = clampPin(proj.progressKm);
          const selected = selectedRunnerId === runner.id;
          return (
            <div key={runner.id} className="flex items-center gap-2" data-testid={`live-rail-row-${runner.bib_number}`}>
              <button
                type="button"
                onClick={() => onSelectRunner?.(runner.id)}
                className={`flex w-[74px] shrink-0 items-center gap-1 truncate text-left text-[11px] font-extrabold sm:w-[112px] ${
                  selected ? "text-blue-700" : "text-slate-700"
                }`}
                title={`${runner.display_name} · ${runner.bib_number}`}
              >
                <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: runner.color }} />
                <span className="truncate">{runner.display_name}</span>
                <span className="shrink-0 text-[9.5px] font-bold text-slate-400">#{runner.bib_number}</span>
              </button>
              <div className="relative h-7 min-w-0 flex-1">
                <div className="absolute top-1/2 right-0 left-0 h-1.5 -translate-y-1/2 rounded-full bg-sky-100" />
                <div
                  className="absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full transition-[width] duration-700"
                  style={{ width: `${pct(proj.progressKm)}%`, backgroundColor: runner.color, opacity: 0.85 }}
                />
                {proj.splits.map((s) => (
                  <span
                    key={s.id}
                    className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
                    style={{ left: `${clampPin(s.checkpointKm)}%`, backgroundColor: runner.color, boxShadow: "0 0 0 1px #cbd5e1" }}
                    title={`${s.checkpointLabel} 실측 통과`}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => onSelectRunner?.(runner.id)}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white px-1.5 py-0.5 text-[9.5px] leading-none font-extrabold text-white shadow-[0_2px_6px_rgba(15,23,42,0.28)] transition-transform hover:scale-105 ${
                    selected ? "ring-2 ring-blue-300" : ""
                  }`}
                  style={{ left: `${pinPct}%`, backgroundColor: runner.color }}
                  aria-label={`${runner.display_name} 예상 위치 ${proj.progressKm.toFixed(1)}km`}
                >
                  {runner.bib_number}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 구간 눈금 — 러너 행과 같은 가로 스케일 */}
      <div className="mt-2 flex items-center gap-2">
        <div className="w-[74px] shrink-0 text-[9.5px] font-bold text-slate-400 sm:w-[112px]">0km</div>
        <div className="relative h-4 min-w-0 flex-1">
          {ticks.map((t, idx) => {
            const left = pct(t.km);
            const anchor = idx === 0 ? "translate-x-0" : t.isFinish ? "-translate-x-full" : "-translate-x-1/2";
            return (
              <span
                key={`${t.km}-${t.label}`}
                className={`absolute top-0 text-[9px] font-bold whitespace-nowrap ${
                  t.isFinish ? "text-blue-600" : "text-slate-400"
                } ${anchor}`}
                style={{ left: `${left}%` }}
              >
                {t.label}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
