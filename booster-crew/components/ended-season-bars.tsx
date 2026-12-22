"use client";

import Link from "next/link";
import { useState } from "react";

import { CrewModal } from "@/components/crew-modal";

export type EndedSeasonSummary = {
  id: string;
  name: string;
  periodLabel: string;
  crewCount: number;
  championName: string | null;
  ruleChips: string[];
  ranked: {
    rank: number;
    crewId: string;
    crewName: string;
    totalKmLabel: string;
    avgLabel: string;
    memberCount: number;
  }[];
};

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="flex items-start gap-3 rounded-xl border border-sky-100 bg-sky-50/50 px-3.5 py-2.5">
      <div className="w-20 shrink-0 text-[11px] font-extrabold text-slate-500">{label}</div>
      <div className="min-w-0 flex-1 text-[12.5px] font-bold leading-relaxed text-slate-800">{value}</div>
    </div>
  );
}

/**
 * /board 하단 — 종료된 시즌을 홈의 '최근 참가 대회 · 시즌'과 같은 슬림 블루 그라데이션 바로 간소화.
 *  · 좌측 트로피 + [크루대항전] 칩 + 시즌 제목 + [종료] 칩, 아래 1줄 메타(기간 · 참여 크루 · 최종 1위)
 *  · 바를 누르면 해당 시즌의 인정 규칙과 최종 포디움(전체 순위)을 모달로 보여 준다.
 */
export function EndedSeasonBars({ items }: { items: EndedSeasonSummary[] }) {
  const [selected, setSelected] = useState<EndedSeasonSummary | null>(null);
  if (items.length === 0) return null;

  return (
    <section className="space-y-2" data-testid="board-ended-seasons" aria-label="종료된 시즌">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="text-[12px] font-extrabold tracking-tight text-slate-500">🏆 종료된 시즌</h2>
        <Link href="/hall" className="whitespace-nowrap text-[11px] font-bold text-blue-600 hover:underline">
          명예의 전당 전체 보기 →
        </Link>
      </div>

      <div className="space-y-2">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`board-ended-season-${item.id}`}
            onClick={() => setSelected(item)}
            className="group flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-3.5 text-left text-white shadow-[0_12px_26px_-16px_rgba(37,99,235,0.7)] transition hover:brightness-105 active:scale-[0.995]"
          >
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20 text-[18px]"
              aria-hidden="true"
            >
              🏆
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-bold">
                <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-[10.5px] font-extrabold">
                  크루대항전
                </span>
                <span className="min-w-0 truncate">{item.name}</span>
                <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-[10.5px] font-extrabold">
                  종료
                </span>
              </span>
              <span className="mt-1 block truncate text-[11.5px] font-semibold opacity-90">
                {item.periodLabel} · 참여 크루 {item.crewCount}개
                {item.championName ? ` · 최종 1위 ${item.championName}` : ""}
              </span>
            </span>
            <span
              className="shrink-0 text-[18px] font-extrabold opacity-70 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            >
              ›
            </span>
          </button>
        ))}
      </div>

      <CrewModal
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        maxWidthClass="max-w-lg"
        title={
          selected ? (
            <span className="flex flex-wrap items-center gap-1.5">
              <span>🏆</span>
              <span>{selected.name}</span>
              <span className="inline-flex rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] font-extrabold text-slate-600">
                종료
              </span>
            </span>
          ) : (
            ""
          )
        }
        description={
          selected
            ? `${selected.periodLabel} · 참여 크루 ${selected.crewCount}개${selected.championName ? ` · 최종 1위 ${selected.championName}` : ""}`
            : null
        }
        footer={
          selected ? (
            <>
              <Link href="/hall" className="btn-ghost !px-3.5 !py-2 !text-[12px]">
                🏆 명예의 전당에서 보기 →
              </Link>
              <button type="button" className="btn-ghost !px-3.5 !py-2 !text-[12px]" onClick={() => setSelected(null)}>
                닫기
              </button>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-3" data-testid="board-ended-season-modal">
            {selected.ruleChips.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold text-slate-500">인정 규칙</div>
                <div className="flex flex-wrap gap-1.5">
                  {selected.ruleChips.map((chip) => (
                    <span key={chip} className="chip">
                      {chip}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {selected.ranked.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-sky-200 py-6 text-center text-[12.5px] text-slate-500">
                이 시즌에는 참전한 크루가 없었습니다.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-500">
                  <span>최종 포디움 · 전체 순위</span>
                  <span>총 누적 거리 기준</span>
                </div>
                <ol className="divide-y divide-sky-100 rounded-2xl border border-sky-100 bg-sky-50/60" data-testid="board-ended-season-standings">
                  {selected.ranked.map((row) => (
                    <li key={row.crewId} className="flex items-center gap-2.5 px-3.5 py-2.5">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold ${
                          row.rank === 1
                            ? "bg-gradient-to-br from-gold-300 to-gold-500 text-slate-900"
                            : row.rank === 2
                              ? "bg-slate-300 text-slate-900"
                              : row.rank === 3
                                ? "bg-amber-500 text-white"
                                : "bg-white text-slate-600 ring-1 ring-sky-100"
                        }`}
                      >
                        {row.rank}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-bold text-slate-900">
                          {row.rank === 1 ? "🥇 " : row.rank === 2 ? "🥈 " : row.rank === 3 ? "🥉 " : ""}
                          {row.crewName}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500">
                          크루원 {row.memberCount}명 · 1인 평균 {row.avgLabel}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[13px] font-extrabold text-blue-600">
                        {row.totalKmLabel}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <DetailRow label="기간" value={selected.periodLabel} />
          </div>
        ) : null}
      </CrewModal>
    </section>
  );
}
