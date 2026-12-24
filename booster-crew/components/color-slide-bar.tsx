"use client";

import { useEffect, useRef } from "react";

import { UnlockLockIcon } from "@/components/unlock-info";

/**
 * 포인트 색상 · 상단 바 — 컴팩트 가로 슬라이드 바 (MY CARD 꾸미기 · MY CREW 꾸미기 공용)
 *  · 큰 3열 카드 그리드 대신 390px 모바일에서 한 화면에 4~5개가 보이는 슬림 칩(너비 62px · 높이 약 46px)을 1줄 가로 스크롤로 배치
 *  · 칩 구성: 짧은 그라데이션 컬러 바(14px) + 짧은 이름 1줄 · 잠긴 옵션은 컬러 바를 흐리게(grayscale) 하고 모서리에 작은 자물쇠 아이콘만
 *  · 현재 선택(active)은 파란 테두리·배경 + 컬러 바 위 흰 원형 체크로 표시
 *  · 잠긴 칩도 탭 가능 — 해금 조건·진행률 안내 박스(UnlockInfoBox)는 각 부모가 이 바 바로 아래에 렌더링한다
 *  · items 는 이미 "해금 먼저 · 잠김 뒤" 로 정렬돼 들어온다(lib/unlocked-first.ts)
 *  · 첫 마운트 때 현재 선택 칩이 가로 화면 밖이면 최소 거리만 스크롤해 바로 보이게 한다
 */
export type ColorSlideItem = {
  id: string;
  label: string;
  /** CSS background (그라데이션 포함) */
  background: string;
  unlocked: boolean;
  active: boolean;
  /** 잠김 안내 1줄 조건 (title·aria-label 용) */
  lockHint: string;
};

const CHIP_CLASS =
  "flex w-[62px] shrink-0 snap-start flex-col rounded-lg border px-1 py-1 text-left transition-colors";

export function ColorSlideBar({
  items,
  testId,
  rowTestId,
  ariaLabel,
  onSelect,
}: {
  items: ColorSlideItem[];
  /** 칩 data-testid — (id) => `card-topcolor-${id}` */
  testId: (id: string) => string;
  rowTestId: string;
  ariaLabel: string;
  /** 해금된 칩이면 선택, 잠긴 칩이면 해금 안내 요청 */
  onSelect: (id: string, unlocked: boolean) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);

  // 현재 선택 칩이 가로 스크롤 밖이면 첫 표시 때만 최소 거리로 끌어와 보이게 한다
  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>('[data-selected="true"]');
    if (!activeEl) return;
    const r = el.getBoundingClientRect();
    const a = activeEl.getBoundingClientRect();
    if (r.width === 0 || a.width === 0) return;
    if (a.left < r.left + 4 || a.right > r.right - 4) {
      const max = Math.max(0, el.scrollWidth - el.clientWidth);
      el.scrollLeft = Math.max(0, Math.min(max, el.scrollLeft + (a.left - r.left) - 8));
    }
  }, []);

  return (
    <div
      ref={rowRef}
      className="flex flex-nowrap items-stretch gap-1.5 overflow-x-auto pb-1 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="group"
      aria-label={ariaLabel}
      data-testid={rowTestId}
      data-sorted="unlocked-first"
    >
      {items.map((o) => (
        <button
          key={o.id}
          type="button"
          data-testid={testId(o.id)}
          data-locked={o.unlocked ? "false" : "true"}
          data-selected={o.active ? "true" : "false"}
          aria-pressed={o.active}
          aria-label={
            o.unlocked
              ? o.label
              : `${o.label} — 잠김. ${o.lockHint}. 누르면 해금 조건과 진행률을 볼 수 있어요`
          }
          title={o.unlocked ? o.label : o.lockHint}
          onClick={() => onSelect(o.id, o.unlocked)}
          className={`${CHIP_CLASS} ${
            o.active
              ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
              : o.unlocked
                ? "border-sky-100 bg-white hover:border-blue-300"
                : "border-slate-200 bg-slate-50/80 hover:border-amber-300"
          }`}
        >
          <span
            className={`relative block h-3.5 w-full rounded-md ${o.unlocked ? "" : "opacity-35 grayscale"}`}
            style={{ background: o.background }}
            aria-hidden="true"
          >
            {o.active ? (
              <span className="absolute top-1/2 right-0.5 flex h-3 w-3 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[7.5px] leading-none font-black text-blue-600 shadow-sm">
                ✓
              </span>
            ) : !o.unlocked ? (
              <span className="absolute top-1/2 right-0.5 flex h-3 w-3 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-slate-500">
                <UnlockLockIcon className="h-2.5 w-2.5" />
              </span>
            ) : null}
          </span>
          <span
            className={`mt-1 flex min-w-0 items-center justify-center text-[9.5px] leading-none font-extrabold ${
              o.active ? "text-blue-700" : o.unlocked ? "text-slate-700" : "text-slate-400"
            }`}
          >
            <span className="truncate">{o.label}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
