"use client";

import Link from "next/link";
import { useState } from "react";

import { CrewAvatar } from "@/components/crew-avatar";
import { CrewIntroModal, type CrewDirectoryViewer } from "@/components/crew-directory";
import type { CrewDirectoryEntry } from "@/lib/crew-directory";

export type ParticipatingCrewItem = {
  id: string;
  name: string;
  color: string;
  avatarUrl: string | null;
  region: string;
  regionCity: string | null;
  memberCount: number;
  /** 순위 표시용 (선택) */
  rank?: number | null;
  /** 총 누적 거리 라벨 (선택, 예: "123.4 km") */
  totalKmLabel?: string | null;
};

/**
 * 시즌 참전 크루 전체 목록 — 로고/이니셜 · 크루명 · 지역 · 크루원 수
 *  · 디렉토리 항목(entryMap)이 있으면 클릭 시 크루 소개 모달(CrewIntroModal),
 *    없으면 크루 페이지(/crews/[id])로 이동한다.
 */
export function ParticipatingCrewList({
  items,
  entryMap,
  viewer,
  seasonName,
  seasonCrewCount,
  windowDays = 28,
  testId = "participating-crew-list",
  maxHeightClass = "max-h-[360px]",
}: {
  items: ParticipatingCrewItem[];
  entryMap?: Record<string, CrewDirectoryEntry>;
  viewer?: CrewDirectoryViewer;
  seasonName?: string | null;
  seasonCrewCount?: number;
  windowDays?: number;
  testId?: string;
  maxHeightClass?: string;
}) {
  const [selected, setSelected] = useState<CrewDirectoryEntry | null>(null);

  if (items.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-sky-200 bg-sky-50/50 py-6 text-center text-[12.5px] text-slate-500">
        이 시즌에는 참전한 크루가 없었습니다.
      </p>
    );
  }

  return (
    <>
      <ul
        className={`grid gap-2 overflow-y-auto pr-1 sm:grid-cols-2 ${maxHeightClass}`}
        data-testid={testId}
      >
        {items.map((c) => {
          const entry = entryMap?.[c.id];
          const inner = (
            <>
              <CrewAvatar name={c.name} color={c.color} avatarUrl={c.avatarUrl} size={38} ring={false} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  {c.rank ? (
                    <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-sky-50 px-1 text-[10px] font-extrabold text-blue-700">
                      {c.rank}
                    </span>
                  ) : null}
                  <span className="truncate text-[13px] font-extrabold text-slate-900">{c.name}</span>
                </span>
                <span className="mt-0.5 block truncate text-[10.5px] font-semibold text-slate-500">
                  📍 {c.regionCity ? `${c.region} ${c.regionCity}` : c.region} · 크루원 {c.memberCount}명
                </span>
              </span>
              {c.totalKmLabel ? (
                <span className="shrink-0 font-mono text-[11.5px] font-extrabold text-blue-600">
                  {c.totalKmLabel}
                </span>
              ) : null}
              <span className="shrink-0 text-[14px] font-extrabold text-slate-300" aria-hidden="true">
                ›
              </span>
            </>
          );
          return (
            <li key={c.id}>
              {entry ? (
                <button
                  type="button"
                  data-testid={`${testId}-crew-${c.id}`}
                  onClick={() => setSelected(entry)}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-sky-100 bg-white px-2.5 py-2 text-left transition-colors hover:border-blue-300 hover:bg-sky-50/70"
                >
                  {inner}
                </button>
              ) : (
                <Link
                  href={`/crews/${c.id}`}
                  data-testid={`${testId}-crew-${c.id}`}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-sky-100 bg-white px-2.5 py-2 transition-colors hover:border-blue-300 hover:bg-sky-50/70"
                >
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ul>

      {selected ? (
        <CrewIntroModal
          entry={selected}
          seasonName={seasonName ?? null}
          seasonCrewCount={seasonCrewCount ?? items.length}
          windowDays={windowDays}
          viewer={viewer}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}
