"use client";

import Link from "next/link";
import { useState } from "react";

import { CrewModal } from "@/components/crew-modal";
import type { HomeRaceItem, HomeRaceKind } from "@/lib/home-races";

const BAR_CLASS: Record<HomeRaceKind, string> = {
  crew_battle:
    "bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-[0_12px_26px_-16px_rgba(37,99,235,0.7)]",
  major:
    "bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300 text-amber-950 shadow-[0_12px_26px_-16px_rgba(217,119,6,0.55)] ring-1 ring-amber-300/80",
  regular:
    "bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-400 text-white shadow-[0_12px_26px_-16px_rgba(5,150,105,0.55)]",
};

const PILL_CLASS: Record<HomeRaceKind, string> = {
  crew_battle: "bg-white/20 text-white",
  major: "bg-amber-950/10 text-amber-950",
  regular: "bg-white/20 text-white",
};

const ICON_BG: Record<HomeRaceKind, string> = {
  crew_battle: "bg-white/20",
  major: "bg-white/50",
  regular: "bg-white/20",
};

const KIND_CHIP: Record<HomeRaceKind, string> = {
  crew_battle: "border-blue-200 bg-blue-50 text-blue-700",
  major: "border-amber-300 bg-amber-50 text-amber-800",
  regular: "border-emerald-200 bg-emerald-50 text-emerald-700",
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
 * /home 상단 캐러셀 아래 — 최근 참가 대회 · 시즌 목록 바(최대 5개).
 *  · 크루대항전(로열 블루) · 메이저 대회(골드/앰버) · 일반 대회(에메랄드/틸) 색상 구분
 *  · 각 바를 누르면 대회 상세 모달(대회명·분류·일시·장소·종목·내 기록/등수·공식 인증·링크)
 */
export function HomeRaceList({ items }: { items: HomeRaceItem[] }) {
  const [selected, setSelected] = useState<HomeRaceItem | null>(null);

  return (
    <section className="space-y-2" data-testid="home-races" aria-label="최근 참가 대회 및 시즌">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="text-[12px] font-extrabold tracking-tight text-slate-500">🏁 최근 참가 대회 · 시즌</h2>
        <Link href="/me" className="whitespace-nowrap text-[11px] font-bold text-blue-600 hover:underline">
          내 참가 대회 전체 →
        </Link>
      </div>

      {items.length === 0 ? (
        <Link
          href="/lounge?tab=marathon"
          data-testid="home-races-empty"
          className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-sky-200 bg-white/80 px-4 py-3.5 text-[12.5px] font-bold text-slate-600 transition hover:border-sky-300 hover:bg-white"
        >
          <span className="min-w-0">
            🏁 아직 참가 신청한 대회가 없어요
            <span className="ml-1 font-semibold text-slate-400">· 광장 대회 일정에서 골라 보세요</span>
          </span>
          <span className="shrink-0 text-blue-600">대회 일정 →</span>
        </Link>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`home-race-bar-${item.kind}`}
              data-race-id={item.id}
              data-race-kind={item.kind}
              onClick={() => setSelected(item)}
              className={`group flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition hover:brightness-105 active:scale-[0.995] ${BAR_CLASS[item.kind]}`}
            >
              <span
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[18px] ${ICON_BG[item.kind]}`}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-bold">
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold ${PILL_CLASS[item.kind]}`}
                  >
                    {item.kindLabel}
                  </span>
                  <span className="min-w-0 truncate">{item.title}</span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold ${PILL_CLASS[item.kind]}`}
                  >
                    {item.statusLabel}
                  </span>
                </span>
                <span className="mt-1 block truncate text-[11.5px] font-semibold opacity-90">
                  {item.dateLabel}
                  {item.subtitle ? ` · ${item.subtitle}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-[18px] font-extrabold opacity-70 transition-transform group-hover:translate-x-0.5" aria-hidden="true">
                ›
              </span>
            </button>
          ))}
        </div>
      )}

      <CrewModal
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={
          selected ? (
            <span className="flex flex-wrap items-center gap-1.5">
              <span>{selected.icon}</span>
              <span>{selected.title}</span>
            </span>
          ) : (
            ""
          )
        }
        description={
          selected ? (
            <span
              data-testid="home-race-modal-kind"
              className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold ${KIND_CHIP[selected.kind]}`}
            >
              {selected.kindLabel}
            </span>
          ) : null
        }
        footer={
          selected ? (
            <>
              {selected.linkUrl ? (
                <a
                  href={selected.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-ghost !px-3.5 !py-2 !text-[12px]"
                >
                  {selected.linkLabel ?? "대회 정보 보기 ↗"}
                </a>
              ) : null}
              {selected.href ? (
                <Link href={selected.href} className="btn-primary !px-3.5 !py-2 !text-[12px]">
                  {selected.hrefLabel ?? "자세히 보기 →"}
                </Link>
              ) : null}
              <button type="button" className="btn-ghost !px-3.5 !py-2 !text-[12px]" onClick={() => setSelected(null)}>
                닫기
              </button>
            </>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-2" data-testid="home-race-modal">
            <DetailRow label="분류" value={`${selected.kindLabel} (${selected.kind === "crew_battle" ? "크루 대항전 시즌" : selected.kind === "major" ? "메이저 대회" : "일반 대회"})`} />
            <DetailRow label="일시" value={selected.eventDateLabel} />
            <DetailRow
              label="장소"
              value={
                selected.region || selected.location
                  ? [selected.region, selected.location].filter(Boolean).join(" · ")
                  : null
              }
            />
            <DetailRow label="종목" value={selected.distances.length > 0 ? selected.distances.join(" · ") : null} />
            <DetailRow
              label={selected.kind === "crew_battle" ? "우리 크루" : "내 기록 · 등수"}
              value={selected.myResult ?? (selected.kind === "crew_battle" ? null : "아직 기록 없음")}
            />
            <DetailRow
              label="공식 인증"
              value={
                selected.official ? (
                  <span className="text-emerald-700">✓ 공식 인증 (기록증·기록 등록 확인)</span>
                ) : (
                  <span className="text-slate-500">참여 신청 기준</span>
                )
              }
            />
            <DetailRow label="주최" value={selected.organizer} />
            <DetailRow label="비고" value={selected.notes} />
          </div>
        ) : null}
      </CrewModal>
    </section>
  );
}
