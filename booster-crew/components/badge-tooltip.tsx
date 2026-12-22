"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type BadgeTip = {
  id: string;
  name: string;
  /** 뷰포트 기준 고정 위치 (left, top) */
  left: number;
  top: number;
  placeBelow: boolean;
  /** 클릭/탭으로 고정된 툴팁 — 마우스 이탈로 닫히지 않는다 */
  pinned: boolean;
};

/** 아이콘 위(공간이 부족하면 아래)에 뜨는 말풍선 툴팁 위치 — 뷰포트 안으로 좌우 보정 */
function tipSpot(el: HTMLElement): { left: number; top: number; placeBelow: boolean } {
  const r = el.getBoundingClientRect();
  const placeBelow = r.top < 64;
  const half = 72;
  const left = Math.min(Math.max(r.left + r.width / 2, half), Math.max(half, window.innerWidth - half));
  return { left, top: placeBelow ? r.bottom + 8 : r.top - 8, placeBelow };
}

/**
 * 뱃지 아이콘 공용 말풍선 툴팁 상태 훅 (CrewBadgeSummary · MemberBadgeMiniRow 공용)
 *  · PC 마우스 호버(pointerenter/leave, pointerType==="mouse") 시 이름 표시
 *  · 모바일 터치/클릭 시 토글 — 바깥 클릭 · 다른 뱃지 탭 · Escape · 스크롤/리사이즈 시 닫힘
 *  · 렌더는 document.body 포털 → 카드 overflow-hidden·3D 플립 안에서도 잘리지 않는다
 */
export function useBadgeTooltip() {
  const [tip, setTip] = useState<BadgeTip | null>(null);
  const tipElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!tip) return;
    function onDocPointerDown(e: PointerEvent) {
      const target = e.target as Node | null;
      if (target && tipElRef.current?.contains(target)) return;
      setTip(null);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setTip(null);
    }
    function onClose() {
      setTip(null);
    }
    document.addEventListener("pointerdown", onDocPointerDown, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", onDocPointerDown, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  }, [tip]);

  function showTip(id: string, name: string, el: HTMLElement, pinned: boolean) {
    tipElRef.current = el;
    setTip({ id, name, ...tipSpot(el), pinned });
  }

  return {
    tip,
    showTip,
    /** 호버가 아닌 고정 툴팁이면 유지, 아니면 같은 뱃지일 때만 닫는다 */
    hideHover(id: string) {
      setTip((prev) => (prev && prev.id === id && !prev.pinned ? null : prev));
    },
    closeTip() {
      setTip(null);
    },
  };
}

/** 뱃지 이름 말풍선 툴팁 (body 포털 · z-40 · whitespace-nowrap) */
export function BadgeNameTooltip({ tip, testId }: { tip: BadgeTip | null; testId?: string }) {
  if (!tip || typeof document === "undefined") return null;
  return createPortal(
    <span
      role="tooltip"
      data-testid={testId}
      className="pointer-events-none fixed z-40 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[10.5px] leading-none font-extrabold text-white shadow-[0_10px_24px_-10px_rgba(15,23,42,0.75)]"
      style={{
        left: tip.left,
        top: tip.top,
        transform: tip.placeBelow ? "translate(-50%, 0)" : "translate(-50%, -100%)",
      }}
    >
      {tip.name}
      <span
        aria-hidden="true"
        className={`absolute left-1/2 h-1.5 w-1.5 -translate-x-1/2 rotate-45 bg-slate-900 ${
          tip.placeBelow ? "-top-[3px]" : "-bottom-[3px]"
        }`}
      />
    </span>,
    document.body,
  );
}
