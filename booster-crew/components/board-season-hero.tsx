"use client";

import { AutoRefresh } from "@/components/auto-refresh";
import { ParticipatingCrewList, type ParticipatingCrewItem } from "@/components/participating-crews";
import { SeasonCountdown } from "@/components/season-countdown";
import { useFlipFace } from "@/components/use-flip-face";
import type { CrewDirectoryViewer } from "@/components/crew-directory";
import type { CrewDirectoryEntry } from "@/lib/crew-directory";

/**
 * /board 진행 중·시작 전 시즌 히어로 카드
 * · 우측 상단 [참전 크루 N개 ↻] 박스를 누르면 카드가 3D 로 뒤집혀
 *   해당 시즌 참전 크루 전체 목록(로고/이니셜 · 크루명 · 지역 · 크루원 수)이 열린다.
 * · 뒷면 우측 상단 [↩ 앞면으로] 로 앞면 복귀.
 */
export function BoardSeasonHero({
  phase,
  seasonName,
  periodLabel,
  startsAtIso,
  daysLeft,
  seasonPct,
  ruleChips,
  participants,
  entryMap,
  viewer,
  windowDays,
}: {
  phase: "active" | "scheduled";
  seasonName: string;
  periodLabel: string;
  startsAtIso: string;
  daysLeft: number | null;
  seasonPct: number;
  ruleChips: string[];
  participants: ParticipatingCrewItem[];
  entryMap?: Record<string, CrewDirectoryEntry>;
  viewer?: CrewDirectoryViewer;
  windowDays?: number;
}) {
  const { side, flip, flipClass } = useFlipFace("front");

  return (
    <div className="board-flip-scene">
      <section
        className={`panel board-flip-card relative overflow-hidden p-5 sm:p-7 ${flipClass}`}
        data-testid="board-season-hero"
        data-flipped={side === "back" ? "true" : "false"}
      >
        <div className="pointer-events-none absolute -top-28 -right-24 h-72 w-72 rounded-full bg-sky-100 blur-3xl" />

        {/* 앞·뒤 면을 같은 그리드 칸에 겹쳐 둔다 — 플립해도 카드 높이는 항상 max(앞, 뒤)로 유지 */}
        <div className="relative grid">
        <div
          className={`col-start-1 row-start-1 ${side === "front" ? "" : "invisible pointer-events-none"}`}
          aria-hidden={side !== "front"}
          data-testid="board-season-hero-front"
        >
            <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tracking-wide">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 ${
                      phase === "active" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-600"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        phase === "active" ? "animate-live-pulse bg-emerald-500" : "bg-amber-500"
                      }`}
                    />
                    {phase === "active" ? "진행 중" : "시작 전"}
                  </span>
                  <span className="rounded-full bg-sky-50 px-2.5 py-1 text-slate-700">{periodLabel}</span>
                  <AutoRefresh />
                </div>
                <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                  {seasonName}
                </h1>
                <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-slate-600">
                  한 시즌 동안 달린 거리로 겨루는 크루대항전. 총 누적 거리와 1인 평균 거리, 두 랭킹으로 비교합니다.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3">
                {phase === "scheduled" ? (
                  <div className="panel-soft px-4 py-3 text-center">
                    <div className="text-[11px] font-semibold text-amber-600">⏳ 시즌 시작까지</div>
                    <SeasonCountdown
                      targetIso={startsAtIso}
                      className="mt-1 block text-[20px] font-extrabold text-slate-900 sm:text-[24px]"
                      doneLabel="시작!"
                    />
                  </div>
                ) : (
                  <div className="panel-soft px-4 py-3 text-center">
                    <div className="text-[11px] font-semibold text-slate-500">시즌 종료까지</div>
                    <div className="mt-0.5 text-2xl font-extrabold text-blue-600">
                      {daysLeft !== null && daysLeft >= 0
                        ? `D-${daysLeft}`
                        : daysLeft === -1
                          ? "종료"
                          : `+${Math.abs(daysLeft ?? 0)}일`}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => flip("back")}
                  aria-expanded={false}
                  aria-label={`참전 크루 ${participants.length}개 — 누르면 전체 목록 보기`}
                  data-testid="board-hero-crews-toggle"
                  className="panel-soft group cursor-pointer px-4 py-3 text-center transition-colors hover:border-blue-300 hover:bg-white"
                >
                  <div className="text-[11px] font-semibold text-slate-500">참전 크루</div>
                  <div className="mt-0.5 text-2xl font-extrabold text-slate-900 group-hover:text-blue-700">
                    {participants.length}개
                  </div>
                  <div className="mt-0.5 text-[10px] font-bold text-blue-500">↻ 누르면 목록</div>
                </button>
              </div>
            </div>

            <div className="relative mt-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sky-50">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400"
                    style={{ width: `${seasonPct}%` }}
                  />
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-slate-500">
                  {phase === "scheduled" ? "시작 전" : `시즌 ${Math.round(seasonPct)}% 진행`}
                </span>
              </div>
              {ruleChips.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {ruleChips.map((chip) => (
                    <span key={chip} className="chip">
                      {chip}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
        </div>
        <div
          className={`col-start-1 row-start-1 h-full ${side === "back" ? "" : "invisible pointer-events-none"}`}
          aria-hidden={side !== "back"}
          data-testid="board-season-hero-back"
        >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold text-blue-700">
                  🏆 참전 크루 전체 목록
                </span>
                <h2 className="mt-2 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                  {seasonName}
                </h2>
                <p className="mt-1 text-[12px] font-semibold text-slate-500">
                  {periodLabel} · 참전 크루 {participants.length}개 · 크루를 누르면 소개 카드가 열려요
                </p>
              </div>
              <button
                type="button"
                data-testid="board-hero-crews-back"
                onClick={() => flip("front")}
                className="btn-ghost shrink-0 !px-3 !py-1.5 !text-[11.5px]"
              >
                ↩ 앞면으로
              </button>
            </div>
            <div className="mt-4">
              <ParticipatingCrewList
                items={participants}
                entryMap={entryMap}
                viewer={viewer}
                seasonName={seasonName}
                seasonCrewCount={participants.length}
                windowDays={windowDays}
                testId="board-hero-crews-list"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
