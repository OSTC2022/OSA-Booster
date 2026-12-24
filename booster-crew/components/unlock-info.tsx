"use client";

import type { ReactNode } from "react";

/**
 * 잠긴 꾸미기·업적 항목 공용 안내 박스 — 클릭/탭하면 "어떻게 해금되는지(조건 + 현재 진행률)"를 즉시 보여 준다.
 *  · MY CARD 꾸미기(card-customizer) · MY CREW 꾸미기(crew-settings-gear) · 원형 엠블럼 테두리(crew-emblem-frame-picker) 공용
 *  · 모바일 터치에서도 호버 없이 탭 한 번으로 보이도록 잠긴 항목 버튼은 disabled 대신 aria-disabled + onClick 으로 이 박스를 띄운다.
 *  · 기존 마일리지 창 색상 잠금 안내(amber)와 같은 톤을 유지한다.
 */
export function UnlockLockIcon({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2.2" stroke="currentColor" strokeWidth="2" />
      <path d="M8.5 11V8.2a3.5 3.5 0 0 1 7 0V11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="15.5" r="1.3" fill="currentColor" />
    </svg>
  );
}

export type UnlockInfoBoxProps = {
  /** 잠긴 항목 이름 (예: "챔피언 골드") */
  title: string;
  /** 해금 조건 한 줄 (예: "크루원 10명 이상") */
  condition: string;
  /** 0~100 진행률 */
  pct: number;
  /** 진행률 한 줄 문구 (예: "현재 4 / 10명 · 6명 남음") */
  progressText?: string;
  /** 진행률 막대 색 (CSS background) */
  barBackground?: string;
  barGlow?: string;
  note?: string;
  /** 왼쪽 미리보기 스와치/원형 등 */
  preview?: ReactNode;
  onClose?: () => void;
  testId?: string;
  closeTestId?: string;
  progressTestId?: string;
  progressTextTestId?: string;
  className?: string;
};

export function UnlockInfoBox({
  title,
  condition,
  pct,
  progressText,
  barBackground = "linear-gradient(90deg, #fbbf24, #f59e0b)",
  barGlow,
  note = "조건을 달성하면 자동으로 열려요.",
  preview,
  onClose,
  testId,
  closeTestId,
  progressTestId,
  progressTextTestId,
  className = "",
}: UnlockInfoBoxProps) {
  const safePct = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={testId}
      className={`mt-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-2.5 py-2 ${className}`}
    >
      <div className="flex items-start gap-2">
        {preview ? <span className="mt-0.5 shrink-0">{preview}</span> : null}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 text-[11.5px] leading-tight font-extrabold text-slate-800">
            <UnlockLockIcon className="h-3 w-3 shrink-0 text-amber-600" />
            <span className="truncate">{title}</span>
            <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] leading-none font-extrabold text-amber-700">
              잠김
            </span>
          </span>
          <span className="mt-0.5 block text-[10.5px] leading-snug font-semibold text-slate-500">
            해금 조건 · <b className="font-extrabold text-slate-700">{condition}</b>
          </span>
        </span>
        {onClose ? (
          <button
            type="button"
            aria-label="잠금 안내 닫기"
            data-testid={closeTestId}
            onClick={onClose}
            className="-mt-1 -mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-white hover:text-slate-600"
          >
            ✕
          </button>
        ) : null}
      </div>
      <div className="mt-1.5 flex items-baseline justify-between gap-2 text-[10.5px] font-bold">
        <span className="shrink-0 whitespace-nowrap text-slate-500">현재 진행률</span>
        <span
          data-testid={progressTextTestId}
          className="min-w-0 text-right leading-snug tabular-nums text-slate-800"
        >
          {progressText ? (
            <>
              {progressText} <span className="ml-1 whitespace-nowrap text-amber-700">{safePct}%</span>
            </>
          ) : (
            <span className="text-amber-700">{safePct}%</span>
          )}
        </span>
      </div>
      <div
        className="mt-1 h-2 w-full overflow-hidden rounded-full bg-white/80 ring-1 ring-amber-200"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={safePct}
        aria-label={`${title} 해금 진행률`}
        data-testid={progressTestId}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{
            width: `${safePct > 0 ? Math.max(safePct, 4) : 0}%`,
            background: barBackground,
            ...(barGlow ? { boxShadow: barGlow } : {}),
          }}
        />
      </div>
      <p className="mt-1 text-[9.5px] leading-snug font-semibold text-slate-400">{note}</p>
    </div>
  );
}
