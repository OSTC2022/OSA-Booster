"use client";

import Link from "next/link";
import { useState } from "react";

import { CrewIntroModal, type CrewDirectoryViewer } from "@/components/crew-directory";
import { ParticipatingCrewList } from "@/components/participating-crews";
import { useFlipFace } from "@/components/use-flip-face";
import type { CrewDirectoryEntry } from "@/lib/crew-directory";
import { formatKm } from "@/lib/format";
import { seasonWindow } from "@/lib/season";
import type { PodiumEntry } from "@/lib/season-ranking";
import type { CrewSeasonRow } from "@/lib/types";

export type { PodiumEntry } from "@/lib/season-ranking";

export type CrewModalContext = {
  entryMap?: Record<string, CrewDirectoryEntry>;
  viewer?: CrewDirectoryViewer;
  seasonName?: string | null;
  seasonCrewCount?: number;
  windowDays?: number;
};

// rankCrewStats 는 서버 컴포넌트에서도 호출할 수 있도록 lib/season-ranking 에서 가져온다

function periodLabel(season: CrewSeasonRow): string {
  const { startsAt, endsAt } = seasonWindow(season);
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .format(d)
      .replace(/-/g, ".");
  return `${fmt(startsAt)} ~ ${fmt(new Date(endsAt.getTime() - 1))}`;
}

const MEDAL = {
  1: {
    label: "우승",
    medal: "🥇",
    name: "text-amber-600",
    ring: "ring-gold-400/60",
    bar: "bg-gradient-to-b from-gold-300 via-gold-400 to-amber-600",
    barText: "text-slate-900",
    glow: "bg-amber-100",
    height: "h-28 sm:h-36",
    size: "text-[22px] sm:text-[34px]",
  },
  2: {
    label: "준우승",
    medal: "🥈",
    name: "text-slate-600",
    ring: "ring-slate-300",
    bar: "bg-gradient-to-b from-slate-200 via-slate-300 to-slate-500",
    barText: "text-slate-900",
    glow: "bg-slate-200/70",
    height: "h-20 sm:h-24",
    size: "text-[18px] sm:text-[26px]",
  },
  3: {
    label: "3위",
    medal: "🥉",
    name: "text-amber-700",
    ring: "ring-amber-500/50",
    bar: "bg-gradient-to-b from-orange-300 via-orange-400 to-amber-700",
    barText: "text-slate-900",
    glow: "bg-orange-100",
    height: "h-14 sm:h-16",
    size: "text-[16px] sm:text-[22px]",
  },
} as const;

function PodiumSlot({
  entry,
  rank,
  canOpenModal,
  onOpenCrew,
}: {
  entry: PodiumEntry | null;
  rank: 1 | 2 | 3;
  canOpenModal: (crewId: string) => boolean;
  onOpenCrew: (crewId: string) => void;
}) {
  const m = MEDAL[rank];
  if (!entry) {
    return (
      <div className="flex flex-col items-center justify-end">
        <div className="mb-2 text-[11px] font-semibold text-slate-500">{rank}위 없음</div>
        <div className={`flex w-full items-start justify-center rounded-t-2xl border border-sky-100 bg-sky-50 pt-3 ${m.height}`}>
          <span className="text-[18px] font-extrabold text-slate-600">{rank}</span>
        </div>
      </div>
    );
  }
  const s = entry.stat;
  const openable = canOpenModal(s.crew.id);
  const inner = (
    <>
      <span
        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-extrabold ring-1 sm:h-7 sm:w-7"
        style={{ background: `${s.crew.color}22`, color: s.crew.color, boxShadow: `inset 0 0 0 1px ${s.crew.color}55` }}
      >
        {rank}
      </span>
      <span className={`mt-1.5 line-clamp-2 max-w-full text-[12px] leading-tight font-extrabold break-all sm:text-[15px] ${m.name} group-hover:underline`}>
        {s.crew.name}
      </span>
      <span className={`mt-1 font-mono text-[17px] leading-none font-extrabold tracking-tight text-slate-900 sm:text-[26px]`}>
        {formatKm(s.totalKm)}
        <span className="ml-0.5 font-sans text-[10px] font-bold text-slate-500 sm:text-[12px]">km</span>
      </span>
      <span className="mt-1 text-[10px] font-semibold text-slate-500 sm:text-[11.5px]">
        1인 평균 <b className="text-slate-800">{formatKm(s.avgPerMemberKm)}km</b>
      </span>
      <span className="text-[10px] font-semibold text-slate-500 sm:text-[11px]">
        크루원 {s.memberCount}명 · 기록 {s.runCount}개
      </span>
    </>
  );
  return (
    <div className="flex min-w-0 flex-col items-center justify-end">
      <div className="pointer-events-none absolute h-40 w-40 rounded-full blur-3xl" style={{ background: "transparent" }} />
      {rank === 1 && <span className="mb-0.5 text-xl sm:text-2xl">👑</span>}
      {openable ? (
        <button
          type="button"
          data-testid={`podium-crew-${s.crew.id}`}
          onClick={() => onOpenCrew(s.crew.id)}
          className="group flex w-full min-w-0 flex-col items-center text-center"
          aria-label={`${s.crew.name} 크루 소개 보기`}
        >
          {inner}
        </button>
      ) : (
        <Link
          href={`/crews/${s.crew.id}`}
          className="group flex w-full min-w-0 flex-col items-center text-center"
        >
          {inner}
        </Link>
      )}
      <div
        className={`mt-2 flex w-full items-start justify-center rounded-t-2xl shadow-[inset_0_2px_0_rgba(255,255,255,0.35)] ${m.bar} ${m.height}`}
      >
        <span className={`mt-2 text-[20px] font-black sm:text-[28px] ${m.barText}`}>{rank}</span>
      </div>
    </div>
  );
}

/** 종료된 시즌 포디움(명예의 전당) — 1위 중앙 금 · 2위 좌 은 · 3위 우 동 + 4위 이하 순위표
 *  크루를 누르면 다른 페이지로 이동하지 않고 광장/홈과 동일한 크루 소개 모달(카드)만 연다. */
export function SeasonPodium({
  season,
  ranked,
  badge = "🏆 명예의 전당",
  entryMap,
  viewer,
  seasonName,
  seasonCrewCount,
  windowDays = 28,
}: {
  season: CrewSeasonRow;
  ranked: PodiumEntry[];
  badge?: string;
} & CrewModalContext) {
  const first = ranked.find((e) => e.rank === 1) ?? null;
  const second = ranked.find((e) => e.rank === 2) ?? null;
  const third = ranked.find((e) => e.rank === 3) ?? null;
  const champion = first?.stat.crew ?? null;
  const [selected, setSelected] = useState<CrewDirectoryEntry | null>(null);
  const { side, flip, flipClass } = useFlipFace("front");

  const participants = ranked.map((e) => {
    const dir = entryMap?.[e.stat.crew.id];
    return {
      id: e.stat.crew.id,
      name: e.stat.crew.name,
      color: e.stat.crew.color,
      avatarUrl: dir?.avatarUrl ?? e.stat.crew.avatar_url ?? null,
      region: dir?.region ?? e.stat.crew.region,
      regionCity: dir?.regionCity ?? e.stat.crew.region_city ?? null,
      memberCount: e.stat.memberCount,
      rank: e.rank,
      totalKmLabel: `${formatKm(e.stat.totalKm)} km`,
    };
  });

  function canOpenModal(crewId: string): boolean {
    return Boolean(entryMap?.[crewId]);
  }
  function openCrew(crewId: string) {
    const entry = entryMap?.[crewId];
    if (entry) setSelected(entry);
  }

  return (
    <>
      <div className="board-flip-scene">
      <section
        className={`panel board-flip-card relative overflow-hidden p-5 sm:p-8 ${flipClass}`}
        data-testid="season-podium-card"
        data-flipped={side === "back" ? "true" : "false"}
      >
        <div className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full bg-amber-50 blur-3xl" />
        <div className="pointer-events-none absolute -right-16 top-10 h-44 w-44 rounded-full bg-blue-50 blur-3xl" />

        {/* 앞·뒤 면을 같은 그리드 칸에 겹쳐 둔다 — 플립해도 카드 높이는 항상 max(앞, 뒤)로 유지 */}
        <div className="relative grid">
        <div
          className={`col-start-1 row-start-1 ${side === "front" ? "" : "invisible pointer-events-none"}`}
          aria-hidden={side !== "front"}
          data-testid="podium-crews-front"
        >
        <div className="relative flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-extrabold tracking-wide text-amber-700">
              {badge}
            </span>
            <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {season.name}
            </h2>
            <p className="mt-1 text-[12px] font-semibold text-slate-500">
              {periodLabel(season)} · 최종 결과 확정
              {champion ? (
                <>
                  {" "}
                  · 우승 <span className="font-bold text-amber-600">{champion.name}</span>
                </>
              ) : null}
            </p>
          </div>
          <button
            type="button"
            data-testid="podium-crews-toggle"
            onClick={() => flip("back")}
            aria-expanded={false}
            aria-label={`참전 크루 ${ranked.length}개 — 누르면 전체 목록 보기`}
            className="chip group shrink-0 cursor-pointer gap-1 text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
          >
            참전 크루 {ranked.length}개
            <span className="text-[10px] font-bold text-blue-500 transition-colors group-hover:text-blue-700">
              ↻ 누르면 목록
            </span>
          </button>
        </div>

        {ranked.length === 0 ? (
          <p className="relative mt-8 rounded-2xl border border-dashed border-sky-200 py-10 text-center text-[13px] text-slate-500">
            이 시즌에는 참전한 크루가 없었습니다.
          </p>
        ) : (
          <>
            <div className="relative mx-auto mt-8 grid max-w-3xl grid-cols-3 items-end gap-2 sm:gap-6">
              <PodiumSlot entry={second} rank={2} canOpenModal={canOpenModal} onOpenCrew={openCrew} />
              <PodiumSlot entry={first} rank={1} canOpenModal={canOpenModal} onOpenCrew={openCrew} />
              <PodiumSlot entry={third} rank={3} canOpenModal={canOpenModal} onOpenCrew={openCrew} />
            </div>
            <div className="mx-auto mt-0 h-2.5 max-w-3xl rounded-b-xl bg-gradient-to-b from-sky-100 to-transparent" />

            {ranked.length > 3 && (
              <div className="relative mx-auto mt-6 max-w-3xl">
                <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-slate-500">
                  <span>4위 이하 최종 순위</span>
                  <span>총 누적 거리 기준</span>
                </div>
                <ul className="divide-y divide-sky-100 rounded-2xl border border-sky-100 bg-sky-50">
                  {ranked.slice(3).map((entry) => {
                    const s = entry.stat;
                    const openable = canOpenModal(s.crew.id);
                    return (
                      <li key={s.crew.id} className="flex items-center gap-3 px-3.5 py-2.5 sm:px-4">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[12px] font-extrabold text-slate-600 ring-1 ring-sky-100">
                          {entry.rank}
                        </span>
                        {openable ? (
                          <button
                            type="button"
                            data-testid={`podium-row-crew-${s.crew.id}`}
                            onClick={() => openCrew(s.crew.id)}
                            className="min-w-0 flex-1 truncate text-left text-[13px] font-bold text-slate-900 hover:text-blue-600"
                          >
                            {s.crew.name}
                          </button>
                        ) : (
                          <Link
                            href={`/crews/${s.crew.id}`}
                            className="min-w-0 flex-1 truncate text-[13px] font-bold text-slate-900 hover:text-blue-600"
                          >
                            {s.crew.name}
                          </Link>
                        )}
                        <span className="hidden text-[11px] font-semibold text-slate-500 sm:inline">
                          1인 평균 {formatKm(s.avgPerMemberKm)}km · 크루원 {s.memberCount}명
                        </span>
                        <span className="shrink-0 font-mono text-[13px] font-extrabold text-blue-600">
                          {formatKm(s.totalKm)}km
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        )}
        </div>
        <div
          className={`col-start-1 row-start-1 h-full ${side === "back" ? "" : "invisible pointer-events-none"}`}
          aria-hidden={side !== "back"}
          data-testid="podium-crews-back"
        >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-extrabold tracking-wide text-amber-700">
                  🏆 참전 크루 전체 목록
                </span>
                <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                  {season.name}
                </h2>
                <p className="mt-1 text-[12px] font-semibold text-slate-500">
                  {periodLabel(season)} · 참전 크루 {ranked.length}개 · 크루를 누르면 소개 카드가 열려요
                </p>
              </div>
              <button
                type="button"
                data-testid="podium-crews-back-button"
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
                seasonName={seasonName ?? null}
                seasonCrewCount={seasonCrewCount ?? ranked.length}
                windowDays={windowDays}
                testId="podium-crews-list"
              />
            </div>
          </div>
        </div>
      </section>
      </div>

      {selected ? (
        <CrewIntroModal
          entry={selected}
          seasonName={seasonName ?? null}
          seasonCrewCount={seasonCrewCount ?? ranked.length}
          windowDays={windowDays}
          viewer={viewer}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}

/** 지난 시즌 챔피언(디펜딩 챔피언) 배너 — 새 시즌 보드 상단용 */
export function DefendingChampionBanner({
  season,
  ranked,
  upcoming = false,
}: {
  season: CrewSeasonRow;
  ranked: PodiumEntry[];
  upcoming?: boolean;
}) {
  const champ = ranked.find((e) => e.rank === 1) ?? null;
  if (!champ || champ.stat.totalKm <= 0) return null;
  const s = champ.stat;
  return (
    <section className="panel relative overflow-hidden border-amber-200 p-5 sm:p-6">
      <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-amber-100 blur-3xl" />
      <div className="pointer-events-none absolute -right-10 bottom-0 h-40 w-40 rounded-full bg-blue-50 blur-3xl" />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold">
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 tracking-wide text-amber-700">
              👑 지난 시즌 챔피언
            </span>
            <span className="text-slate-500">{season.name} · {periodLabel(season)}</span>
          </div>
          <h2 className="mt-2.5 flex flex-wrap items-baseline gap-x-2 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            <span className="text-[22px] sm:text-[26px]">🏆</span>
            <Link href={`/crews/${s.crew.id}`} className="text-amber-600 hover:underline">
              {s.crew.name}
            </Link>
            <span className="text-[13px] font-bold text-slate-700 sm:text-[15px]">
              {upcoming ? "— 곧 시작되는 이번 시즌, 왕좌 방어전!" : "— 이번 시즌 왕좌 방어전!"}
            </span>
          </h2>
          <p className="mt-1.5 text-[12px] font-semibold text-slate-500">
            지난 시즌 총 누적 <b className="text-slate-900">{formatKm(s.totalKm)}km</b> · 1인 평균{" "}
            <b className="text-slate-900">{formatKm(s.avgPerMemberKm)}km</b> · 크루원 {s.memberCount}명
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {ranked.slice(0, 3).map((e) => (
            <Link
              key={e.stat.crew.id}
              href={`/crews/${e.stat.crew.id}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11.5px] font-bold text-slate-800 hover:border-amber-300 hover:text-amber-700"
            >
              <span>{e.rank === 1 ? "🥇" : e.rank === 2 ? "🥈" : "🥉"}</span>
              <span className="max-w-[8.5rem] truncate">{e.stat.crew.name}</span>
            </Link>
          ))}
          <Link
            href="/hall"
            className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1.5 text-[11.5px] font-extrabold text-amber-700 hover:bg-amber-100"
          >
            명예의 전당 →
          </Link>
        </div>
      </div>
    </section>
  );
}
