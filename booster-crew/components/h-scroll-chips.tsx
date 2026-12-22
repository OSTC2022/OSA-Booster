"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

/** 크루방 상단 탭 · 게시판 카테고리 칩 공통 규격 — 높이·패딩·폰트 크기를 하나로 통일 */
export const H_CHIP_CLASS =
  "inline-flex h-9 shrink-0 snap-start items-center justify-center gap-1 whitespace-nowrap rounded-xl border px-3.5 text-[12.5px] font-bold leading-none transition-colors";
/** 크루방 상단 탭 전용 컴팩트 칩 — PC(1280·1440)에서 크루 전환·모든 탭·크루 관리·순서 편집까지 한 줄에 다 들어가게 */
export const H_CHIP_CLASS_COMPACT =
  "inline-flex h-9 shrink-0 snap-start items-center justify-center gap-1 whitespace-nowrap rounded-xl border px-2.5 text-[12px] font-bold leading-none transition-colors";
export const H_CHIP_ACTIVE = "border-blue-500 bg-blue-50 text-blue-700";
export const H_CHIP_IDLE = "border-sky-100 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50";

export type HChipItem = {
  key: string;
  href: string;
  label: string;
  active?: boolean;
  testId?: string;
  /** 비활성 칩 색상 오버라이드 (미지정 시 H_CHIP_IDLE) — 예: `⚙️ 크루 관리` 탭 */
  className?: string;
  /** next/link prefetch 여부 (기본 true) */
  prefetch?: boolean;
};

/**
 * 가로 슬라이드 칩 스트립 (모바일 390px에서도 절대 줄바꿈 없음)
 *  · flex-nowrap + overflow-x-auto + no-scrollbar + snap
 *  · 활성 탭이 화면 밖이면 가운데로 부드럽게 스크롤
 *  · 오른쪽에 더 볼 칩이 있을 때만 페이드 힌트(mask-image)
 *  · twoRow: 2줄 가로 슬라이드(grid-rows-2 grid-flow-col) — 위에서 아래로 채우고 열 단위로 가로 스크롤
 *  · leading: 탭 그리드(2줄 모드에서는 같은 grid) 앞에 들어가는 칩들 — 예: 크루 전환 칩(display:contents 라 각각 셀이 된다)
 *  · trailing: 오른쪽 끝 고정 영역(ml-auto) — 자리가 남으면 맨 오른쪽, 넘치면 칩 뒤에 붙어 스크롤된다
 */
export function HChipStrip({
  items,
  ariaLabel,
  testId,
  leading,
  trailing,
  compact = false,
  twoRow = false,
  className = "",
}: {
  items: HChipItem[];
  ariaLabel: string;
  testId?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  /** 컴팩트 칩 규격(H_CHIP_CLASS_COMPACT)과 좁은 간격(gap-1) — 크루방 상단 탭에서만 사용 */
  compact?: boolean;
  /** 2줄 가로 슬라이드 모드 */
  twoRow?: boolean;
  className?: string;
}) {
  const chipClass = compact ? H_CHIP_CLASS_COMPACT : H_CHIP_CLASS;
  const gapClass = compact ? "gap-1" : "gap-1.5";
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [showFade, setShowFade] = useState(false);
  const activeSignature = items.map((i) => `${i.key}:${i.active ? "1" : "0"}`).join("|") + `|${twoRow ? "2" : "1"}`;

  const updateFade = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setShowFade(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>('[data-chip-active="true"]');
    if (activeEl) {
      const max = Math.max(0, el.scrollWidth - el.clientWidth);
      const target = activeEl.offsetLeft - (el.clientWidth - activeEl.offsetWidth) / 2;
      const clamped = Math.max(0, Math.min(max, Math.round(target)));
      if (Math.abs(el.scrollLeft - clamped) > 4) el.scrollTo({ left: clamped, behavior: "smooth" });
    }
    const raf = window.requestAnimationFrame(updateFade);
    return () => window.cancelAnimationFrame(raf);
  }, [activeSignature, updateFade]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    updateFade();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(updateFade);
      ro.observe(el);
    }
    window.addEventListener("resize", updateFade);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateFade);
    };
  }, [updateFade]);

  const fadeStyle: React.CSSProperties | undefined = showFade
    ? {
        maskImage: "linear-gradient(to right, #000 88%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to right, #000 88%, transparent 100%)",
      }
    : undefined;

  const chips = items.map((item) => (
    <Link
      key={item.key}
      href={item.href}
      prefetch={item.prefetch ?? true}
      aria-current={item.active ? "page" : undefined}
      data-testid={item.testId}
      data-chip-active={item.active ? "true" : "false"}
      className={`${chipClass} ${item.active ? H_CHIP_ACTIVE : (item.className ?? H_CHIP_IDLE)}`}
    >
      {item.label}
    </Link>
  ));

  return (
    <div className={`relative min-w-0 ${className}`} data-testid={testId} data-two-row={twoRow ? "true" : "false"}>
      <div
        ref={scrollerRef}
        onScroll={updateFade}
        role="navigation"
        aria-label={ariaLabel}
        data-testid={testId ? `${testId}-scroller` : undefined}
        style={fadeStyle}
        className={`no-scrollbar flex flex-nowrap items-center ${gapClass} overflow-x-auto scroll-smooth px-0.5 py-0.5 pb-1 snap-x snap-proximity`}
      >
        {twoRow ? (
          <div
            data-testid={testId ? `${testId}-rows2` : undefined}
            className={`grid shrink-0 grow-0 auto-cols-max grid-flow-col grid-rows-2 ${gapClass} snap-x snap-proximity`}
          >
            {leading}
            {chips}
          </div>
        ) : (
          <>
            {leading}
            {chips}
          </>
        )}
        {trailing ? <div className="ml-auto flex shrink-0 items-center gap-1 pl-1">{trailing}</div> : null}
      </div>
    </div>
  );
}
