"use client";

import { useState } from "react";

import { formatPbDate, type PbDetail } from "@/lib/pb";

/**
 * 대표 PB 카드 — 누르면 3D 플립(rotateY(180deg))으로 뒤집혀 달성 대회명·달성 일시가 보이고,
 * 다시 누르면 앞면으로 돌아온다.
 *  · 달성 대회 정보가 없으면 "달성 대회 정보 미입력 · 프로필에서 추가" 안내를 보여 준다.
 */
export function PbFlipCard({
  label,
  value,
  detail,
  testId = "pb-flip-card",
  heightClass = "h-[96px]",
}: {
  /** 종목 라벨 (5K · 10K · Half · Full) */
  label: string;
  /** 기록 시간 문자열 (예: 2:18:00) */
  value: string | null;
  /** 달성 대회 정보 { race, date } — 없으면 null */
  detail: PbDetail | null;
  testId?: string;
  heightClass?: string;
}) {
  const [flipped, setFlipped] = useState(false);
  const hasDetail = Boolean(detail && (detail.race || detail.date));
  const dateLabel = formatPbDate(detail?.date ?? null);

  return (
    <button
      type="button"
      onClick={() => setFlipped((v) => !v)}
      aria-pressed={flipped}
      aria-label={`대표 PB ${label} ${value ?? "-"} — 눌러서 달성 대회 ${flipped ? "앞면으로" : "보기"}`}
      title={flipped ? "눌러서 앞면으로" : "눌러서 달성 대회 보기"}
      data-testid={testId}
      data-flipped={flipped ? "true" : "false"}
      className={`pb-flip group block w-full shrink-0 cursor-pointer text-left ${heightClass}`}
    >
      <span className={`pb-flip-inner ${flipped ? "is-flipped" : ""}`}>
        {/* 앞면 — 대표 PB */}
        <span className="pb-flip-face pb-flip-front flex flex-col justify-center rounded-2xl bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-400 px-4 py-3 text-white shadow-[0_12px_26px_-16px_rgba(37,99,235,0.75)]">
          <span className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold tracking-wide text-blue-50">
              🏅 대표 PB · {label.toUpperCase()}
            </span>
            <span
              data-testid={`${testId}-flip-icon`}
              aria-hidden="true"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20 text-white/95"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <path d="M21 3v6h-6" />
              </svg>
            </span>
          </span>
          <span className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-[26px] leading-none font-extrabold tracking-tight sm:text-[30px]">
              {value ?? "-"}
            </span>
            <span className="text-[11.5px] font-bold text-blue-50">{label}</span>
          </span>
        </span>

        {/* 뒷면 — 달성 대회명 · 달성 일시 */}
        <span
          data-testid={`${testId}-back`}
          className="pb-flip-face pb-flip-back flex flex-col justify-center rounded-2xl border border-blue-400/60 bg-gradient-to-r from-slate-900 via-blue-900 to-blue-700 px-4 py-3 text-white shadow-[0_12px_26px_-16px_rgba(37,99,235,0.85)]"
        >
          <span className="flex items-center justify-between gap-2 text-[10.5px] font-extrabold tracking-wide text-sky-200">
            <span>
              🏁 달성 대회 · {label.toUpperCase()}
            </span>
            <span className="font-mono text-sky-100">{value ?? "-"}</span>
          </span>
          {hasDetail ? (
            <>
              <span
                data-testid={`${testId}-race`}
                className="mt-1 truncate text-[14px] leading-snug font-extrabold text-white"
              >
                {detail?.race ?? "대회명 미입력"}
              </span>
              <span data-testid={`${testId}-date`} className="mt-0.5 text-[11.5px] font-bold text-sky-100">
                {dateLabel ? `📅 ${dateLabel}` : "달성 일시 미입력"}
              </span>
            </>
          ) : (
            <span
              data-testid={`${testId}-empty`}
              className="mt-1 text-[12px] leading-snug font-bold text-sky-100"
            >
              달성 대회 정보 미입력 · 프로필에서 추가
            </span>
          )}
          <span
            data-testid={`${testId}-back-flip-icon`}
            aria-hidden="true"
            className="absolute right-3 bottom-2.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-sky-100"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 12a9 9 0 1 0 2.64-6.36" />
              <path d="M3 21v-6h6" />
            </svg>
          </span>
        </span>
      </span>
    </button>
  );
}
