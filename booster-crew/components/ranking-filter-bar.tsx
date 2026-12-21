"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  AGE_GROUP_TABS,
  GENDER_TABS,
  OFFICIAL_DISTANCES,
  REGION_FILTER_OPTIONS,
  type AgeTabId,
  type GenderTabId,
  type OfficialDistanceId,
} from "@/lib/official-records";

export type RankingCounts = {
  event: Record<string, number>;
  scope: { all: number; crew: number };
  age: Record<string, number>;
  gender: Record<string, number>;
  region: Record<string, number>;
};

type Props = {
  distance: OfficialDistanceId;
  scope: "all" | "crew";
  age: AgeTabId;
  gender: GenderTabId;
  region: string;
  hasCrew: boolean;
  myCrewName: string | null;
  counts: RankingCounts;
};

function pillClass(active: boolean) {
  return `inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[12px] font-extrabold transition-colors ${
    active
      ? "bg-blue-600 text-white shadow-sm"
      : "border border-sky-100 bg-white text-slate-600 hover:border-blue-300 hover:bg-sky-50 hover:text-blue-700"
  }`;
}

function countClass(active: boolean) {
  return `text-[10.5px] font-bold ${active ? "text-blue-100" : "text-slate-400"}`;
}

/**
 * 개인전 공식기록 랭킹 다중 필터 — 범위 · 종목 · 나이대 · 성별 · 지역(활동 지역 시/도)을
 * 옵션 선택 방식으로 조합해 URL 쿼리로 반영한다. (필터를 바꾸면 1페이지로 이동)
 */
export function RankingFilterBar({
  distance,
  scope,
  age,
  gender,
  region,
  hasCrew,
  myCrewName,
  counts,
}: Props) {
  const router = useRouter();

  function buildHref(overrides: Partial<{ distance: OfficialDistanceId; scope: "all" | "crew"; age: AgeTabId; gender: GenderTabId; region: string }> = {}) {
    const p = new URLSearchParams();
    p.set("event", overrides.distance ?? distance);
    const s = overrides.scope ?? scope;
    if (s !== "all") p.set("scope", s);
    const a = overrides.age ?? age;
    if (a !== "all") p.set("age", a);
    const g = overrides.gender ?? gender;
    if (g !== "all") p.set("gender", g);
    const rg = overrides.region ?? region;
    if (rg !== "all") p.set("region", rg);
    return `/ranking?${p.toString()}`;
  }

  const active =
    scope !== "all" || age !== "all" || gender !== "all" || region !== "all" || distance !== "full";

  return (
    <section className="panel p-4 sm:p-5" data-testid="ranking-filters">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[14px] font-extrabold text-slate-900">🔎 랭킹 필터</h2>
        {active ? (
          <Link
            href="/ranking?event=full"
            data-testid="ranking-filter-reset"
            className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-500 transition-colors hover:border-blue-300 hover:text-blue-700"
          >
            ↺ 필터 초기화
          </Link>
        ) : (
          <span className="text-[11px] font-semibold text-slate-400">옵션을 조합해 원하는 랭킹만 볼 수 있어요</span>
        )}
      </div>

      <div className="mt-3 space-y-3">
        {/* 범위 */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5" role="group" aria-label="범위 선택">
          <span className="w-12 shrink-0 text-[11px] font-extrabold text-slate-500">범위</span>
          <Link
            href={buildHref({ scope: "all" })}
            data-testid="ranking-scope-all"
            aria-current={scope === "all" ? "true" : undefined}
            className={pillClass(scope === "all")}
          >
            전체 회원 <span className={countClass(scope === "all")}>{counts.scope.all}</span>
          </Link>
          {hasCrew ? (
            <Link
              href={buildHref({ scope: "crew" })}
              data-testid="ranking-scope-crew"
              aria-current={scope === "crew" ? "true" : undefined}
              title={myCrewName ? `${myCrewName} 크루원만` : undefined}
              className={pillClass(scope === "crew")}
            >
              우리 크루 내{myCrewName ? ` (${myCrewName})` : ""}{" "}
              <span className={countClass(scope === "crew")}>{counts.scope.crew}</span>
            </Link>
          ) : (
            <span
              data-testid="ranking-scope-crew-disabled"
              className="inline-flex cursor-not-allowed items-center rounded-xl border border-sky-100 bg-sky-50/50 px-3 py-1.5 text-[12px] font-bold text-slate-400"
            >
              우리 크루 내 (소속 크루 없음)
            </span>
          )}
        </div>

        {/* 종목 */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5" role="group" aria-label="종목 선택">
          <span className="w-12 shrink-0 text-[11px] font-extrabold text-slate-500">종목</span>
          {OFFICIAL_DISTANCES.map((d) => {
            const isActive = d.id === distance;
            return (
              <Link
                key={d.id}
                href={buildHref({ distance: d.id })}
                role="tab"
                aria-selected={isActive}
                data-testid={`ranking-event-${d.id}`}
                className={pillClass(isActive)}
              >
                {d.label}
                <span className={countClass(isActive)}>{counts.event[d.id] ?? 0}</span>
              </Link>
            );
          })}
        </div>

        {/* 나이대 */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5" role="group" aria-label="나이대 선택">
          <span className="w-12 shrink-0 text-[11px] font-extrabold text-slate-500">나이대</span>
          {AGE_GROUP_TABS.map((t) => {
            const isActive = t.id === age;
            return (
              <Link
                key={t.id}
                href={buildHref({ age: t.id })}
                role="tab"
                aria-selected={isActive}
                data-testid={`ranking-age-${t.id}`}
                className={`rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors ${
                  isActive
                    ? "bg-slate-900 text-white"
                    : "border border-sky-100 bg-white text-slate-600 hover:bg-sky-50"
                }`}
              >
                {t.label}
                <span className={`ml-1 ${isActive ? "text-slate-300" : "text-slate-400"}`}>
                  {counts.age[t.id] ?? 0}
                </span>
              </Link>
            );
          })}
        </div>

        {/* 성별 + 지역 */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5" role="group" aria-label="성별 선택">
            <span className="w-12 shrink-0 text-[11px] font-extrabold text-slate-500">성별</span>
            {GENDER_TABS.map((g) => {
              const isActive = g.id === gender;
              return (
                <Link
                  key={g.id}
                  href={buildHref({ gender: g.id })}
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`ranking-gender-${g.id}`}
                  className={pillClass(isActive)}
                >
                  {g.label}
                  <span className={countClass(isActive)}>{counts.gender[g.id] ?? 0}</span>
                </Link>
              );
            })}
          </div>

          <div className="flex min-w-[200px] flex-1 items-center gap-2">
            <label htmlFor="ranking-region" className="shrink-0 text-[11px] font-extrabold text-slate-500">
              지역
            </label>
            <select
              id="ranking-region"
              data-testid="ranking-region-select"
              value={region}
              onChange={(e) => {
                router.push(buildHref({ region: e.target.value }), { scroll: false });
              }}
              className="field !w-auto min-w-0 flex-1 !py-1.5 text-[12px] font-bold"
            >
              <option value="all">전체 지역 · 소속 크루 활동 지역 기준</option>
              {REGION_FILTER_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} ({counts.region[opt.id] ?? 0})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </section>
  );
}
