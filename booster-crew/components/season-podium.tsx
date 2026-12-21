import Link from "next/link";

import { formatKm } from "@/lib/format";
import { seasonWindow } from "@/lib/season";
import type { CrewSeasonStats } from "@/lib/stats";
import type { CrewSeasonRow } from "@/lib/types";

export type PodiumEntry = {
  stat: CrewSeasonStats;
  rank: number;
};

/** 참전 크루를 총 누적 거리(동률 시 1인 평균) 순으로 정렬해 등수 매김 */
export function rankCrewStats(stats: CrewSeasonStats[]): PodiumEntry[] {
  return [...stats]
    .filter((s) => s.entry !== null)
    .sort(
      (a, b) =>
        b.totalKm - a.totalKm ||
        b.avgPerMemberKm - a.avgPerMemberKm ||
        b.activeMemberCount - a.activeMemberCount ||
        a.crew.name.localeCompare(b.crew.name),
    )
    .map((stat, i) => ({ stat, rank: i + 1 }));
}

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
    name: "text-gold-300",
    ring: "ring-gold-400/60",
    bar: "bg-gradient-to-b from-gold-300 via-gold-400 to-amber-600",
    barText: "text-night-950",
    glow: "bg-gold-400/20",
    height: "h-28 sm:h-36",
    size: "text-[22px] sm:text-[34px]",
  },
  2: {
    label: "준우승",
    medal: "🥈",
    name: "text-slate-200",
    ring: "ring-slate-300/50",
    bar: "bg-gradient-to-b from-slate-200 via-slate-300 to-slate-500",
    barText: "text-night-950",
    glow: "bg-slate-300/15",
    height: "h-20 sm:h-24",
    size: "text-[18px] sm:text-[26px]",
  },
  3: {
    label: "3위",
    medal: "🥉",
    name: "text-ember-300",
    ring: "ring-ember-400/50",
    bar: "bg-gradient-to-b from-orange-300 via-orange-400 to-amber-700",
    barText: "text-night-950",
    glow: "bg-ember-400/15",
    height: "h-14 sm:h-16",
    size: "text-[16px] sm:text-[22px]",
  },
} as const;

function PodiumSlot({ entry, rank }: { entry: PodiumEntry | null; rank: 1 | 2 | 3 }) {
  const m = MEDAL[rank];
  if (!entry) {
    return (
      <div className="flex flex-col items-center justify-end">
        <div className="mb-2 text-[11px] font-semibold text-slate-500">{rank}위 없음</div>
        <div className={`flex w-full items-start justify-center rounded-t-2xl border border-white/8 bg-white/3 pt-3 ${m.height}`}>
          <span className="text-[18px] font-extrabold text-slate-600">{rank}</span>
        </div>
      </div>
    );
  }
  const s = entry.stat;
  return (
    <div className="flex min-w-0 flex-col items-center justify-end">
      <div className="pointer-events-none absolute h-40 w-40 rounded-full blur-3xl" style={{ background: "transparent" }} />
      {rank === 1 && <span className="mb-0.5 text-xl sm:text-2xl">👑</span>}
      <Link
        href={`/crews/${s.crew.id}`}
        className="group flex w-full min-w-0 flex-col items-center text-center"
      >
        <span
          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-extrabold ring-1 sm:h-7 sm:w-7"
          style={{ background: `${s.crew.color}22`, color: s.crew.color, boxShadow: `inset 0 0 0 1px ${s.crew.color}55` }}
        >
          {rank}
        </span>
        <span className={`mt-1.5 line-clamp-2 max-w-full text-[12px] leading-tight font-extrabold break-all sm:text-[15px] ${m.name} group-hover:underline`}>
          {s.crew.name}
        </span>
        <span className={`mt-1 font-mono text-[17px] leading-none font-extrabold tracking-tight text-white sm:text-[26px]`}>
          {formatKm(s.totalKm)}
          <span className="ml-0.5 font-sans text-[10px] font-bold text-slate-400 sm:text-[12px]">km</span>
        </span>
        <span className="mt-1 text-[10px] font-semibold text-slate-400 sm:text-[11.5px]">
          1인 평균 <b className="text-slate-200">{formatKm(s.avgPerMemberKm)}km</b>
        </span>
        <span className="text-[10px] font-semibold text-slate-500 sm:text-[11px]">
          크루원 {s.memberCount}명 · 기록 {s.runCount}개
        </span>
      </Link>
      <div
        className={`mt-2 flex w-full items-start justify-center rounded-t-2xl shadow-[inset_0_2px_0_rgba(255,255,255,0.35)] ${m.bar} ${m.height}`}
      >
        <span className={`mt-2 text-[20px] font-black sm:text-[28px] ${m.barText}`}>{rank}</span>
      </div>
    </div>
  );
}

/** 종료된 시즌 포디움(명예의 전당) — 1위 중앙 금 · 2위 좌 은 · 3위 우 동 + 4위 이하 순위표 */
export function SeasonPodium({
  season,
  ranked,
  badge = "🏆 명예의 전당",
}: {
  season: CrewSeasonRow;
  ranked: PodiumEntry[];
  badge?: string;
}) {
  const first = ranked.find((e) => e.rank === 1) ?? null;
  const second = ranked.find((e) => e.rank === 2) ?? null;
  const third = ranked.find((e) => e.rank === 3) ?? null;
  const champion = first?.stat.crew ?? null;

  return (
    <section className="panel relative overflow-hidden p-5 sm:p-8">
      <div className="pointer-events-none absolute -top-24 left-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full bg-gold-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 top-10 h-44 w-44 rounded-full bg-ember-500/15 blur-3xl" />

      <div className="relative flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-400/35 bg-gold-400/10 px-3 py-1 text-[11px] font-extrabold tracking-wide text-gold-300">
            {badge}
          </span>
          <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-white sm:text-3xl">
            {season.name}
          </h2>
          <p className="mt-1 text-[12px] font-semibold text-slate-400">
            {periodLabel(season)} · 최종 결과 확정
            {champion ? (
              <>
                {" "}
                · 우승 <span className="font-bold text-gold-300">{champion.name}</span>
              </>
            ) : null}
          </p>
        </div>
        <span className="chip shrink-0 text-slate-300">참전 크루 {ranked.length}개</span>
      </div>

      {ranked.length === 0 ? (
        <p className="relative mt-8 rounded-2xl border border-dashed border-white/12 py-10 text-center text-[13px] text-slate-400">
          이 시즌에는 참전한 크루가 없었습니다.
        </p>
      ) : (
        <>
          <div className="relative mx-auto mt-8 grid max-w-3xl grid-cols-3 items-end gap-2 sm:gap-6">
            <PodiumSlot entry={second} rank={2} />
            <PodiumSlot entry={first} rank={1} />
            <PodiumSlot entry={third} rank={3} />
          </div>
          <div className="mx-auto mt-0 h-2.5 max-w-3xl rounded-b-xl bg-gradient-to-b from-white/10 to-transparent" />

          {ranked.length > 3 && (
            <div className="relative mx-auto mt-6 max-w-3xl">
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-slate-400">
                <span>4위 이하 최종 순위</span>
                <span>총 누적 거리 기준</span>
              </div>
              <ul className="divide-y divide-white/6 rounded-2xl border border-white/8 bg-white/3">
                {ranked.slice(3).map((entry) => {
                    const s = entry.stat;
                    return (
                      <li key={s.crew.id} className="flex items-center gap-3 px-3.5 py-2.5 sm:px-4">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/8 text-[12px] font-extrabold text-slate-300">
                          {entry.rank}
                        </span>
                        <Link
                          href={`/crews/${s.crew.id}`}
                          className="min-w-0 flex-1 truncate text-[13px] font-bold text-white hover:text-ember-300"
                        >
                          {s.crew.name}
                        </Link>
                        <span className="hidden text-[11px] font-semibold text-slate-400 sm:inline">
                          1인 평균 {formatKm(s.avgPerMemberKm)}km · 크루원 {s.memberCount}명
                        </span>
                        <span className="shrink-0 font-mono text-[13px] font-extrabold text-gold-300">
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
    </section>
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
    <section className="panel relative overflow-hidden border-gold-400/35 p-5 sm:p-6">
      <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-gold-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-10 bottom-0 h-40 w-40 rounded-full bg-ember-500/15 blur-3xl" />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold">
            <span className="rounded-full border border-gold-400/40 bg-gold-400/15 px-2.5 py-1 tracking-wide text-gold-300">
              👑 지난 시즌 챔피언
            </span>
            <span className="text-slate-400">{season.name} · {periodLabel(season)}</span>
          </div>
          <h2 className="mt-2.5 flex flex-wrap items-baseline gap-x-2 text-xl font-extrabold tracking-tight text-white sm:text-2xl">
            <span className="text-[22px] sm:text-[26px]">🏆</span>
            <Link href={`/crews/${s.crew.id}`} className="text-gold-300 hover:underline">
              {s.crew.name}
            </Link>
            <span className="text-[13px] font-bold text-slate-300 sm:text-[15px]">
              {upcoming ? "— 곧 시작되는 이번 시즌, 왕좌 방어전!" : "— 이번 시즌 왕좌 방어전!"}
            </span>
          </h2>
          <p className="mt-1.5 text-[12px] font-semibold text-slate-400">
            지난 시즌 총 누적 <b className="text-white">{formatKm(s.totalKm)}km</b> · 1인 평균{" "}
            <b className="text-white">{formatKm(s.avgPerMemberKm)}km</b> · 크루원 {s.memberCount}명
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {ranked.slice(0, 3).map((e) => (
            <Link
              key={e.stat.crew.id}
              href={`/crews/${e.stat.crew.id}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/5 px-2.5 py-1.5 text-[11.5px] font-bold text-slate-200 hover:border-gold-400/50 hover:text-gold-200"
            >
              <span>{e.rank === 1 ? "🥇" : e.rank === 2 ? "🥈" : "🥉"}</span>
              <span className="max-w-[8.5rem] truncate">{e.stat.crew.name}</span>
            </Link>
          ))}
          <Link
            href="/hall"
            className="inline-flex items-center gap-1 rounded-full bg-gold-400/15 px-2.5 py-1.5 text-[11.5px] font-extrabold text-gold-300 hover:bg-gold-400/25"
          >
            명예의 전당 →
          </Link>
        </div>
      </div>
    </section>
  );
}

