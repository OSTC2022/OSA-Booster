"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type BadgeTip = {
  id: string;
  name: string;
  /** 아이콘 가로 정중앙 (뷰포트 기준 px) — 꼬리는 항상 이 x를 가리킨다 */
  anchorX: number;
  /** 말풍선 세로 기준선 (위: 아이콘 top - 8, 아래: 아이콘 bottom + 8) */
  anchorY: number;
  placeBelow: boolean;
  /** 클릭/탭으로 고정된 툴팁 — 마우스 이탈로 닫히지 않는다 */
  pinned: boolean;
};

/** 화면 좌우 끝에서 말풍선 박스가 유지하는 최소 여백(px) */
const VIEWPORT_EDGE = 6;
/** 꼬리(6px 회전 사각형) 중심이 둥근 모서리 안쪽에 머무는 최소 거리(px) */
const ARROW_PAD = 10;

/** 아이콘 위(공간이 부족하면 아래)에 뜨는 말풍선 툴팁 기준점 — 좌우 보정은 렌더 시 실제 폭으로 계산 */
function tipSpot(el: HTMLElement): { anchorX: number; anchorY: number; placeBelow: boolean } {
  const r = el.getBoundingClientRect();
  const placeBelow = r.top < 64;
  return {
    anchorX: r.left + r.width / 2,
    anchorY: placeBelow ? r.bottom + 8 : r.top - 8,
    placeBelow,
  };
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

/**
 * 말풍선 본체 — 실제 렌더 폭을 측정해
 *  · 박스는 화면 좌우 여백 안으로 밀어 넣어 잘리지 않게 하고(VIEWPORT_EDGE)
 *  · 꼬리(삼각형)는 아이콘 가로 정중앙(anchorX)을 정확히 가리키게 따로 배치한다
 *    (박스가 화면 끝에서 밀려도 꼬리만 박스 안쪽에서 이동 → 아이콘-꼬리 중심 오차 0px)
 */
function BadgeTooltipBubble({ tip, testId }: { tip: BadgeTip; testId?: string }) {
  const boxRef = useRef<HTMLSpanElement | null>(null);
  const [pos, setPos] = useState<{ left: number; arrowLeft: number } | null>(null);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const w = el.offsetWidth;
    const vw = window.innerWidth;
    const left = Math.max(VIEWPORT_EDGE, Math.min(tip.anchorX - w / 2, vw - VIEWPORT_EDGE - w));
    const arrowLeft = Math.min(
      Math.max(tip.anchorX - left, ARROW_PAD),
      Math.max(ARROW_PAD, w - ARROW_PAD),
    );
    setPos({ left, arrowLeft });
  }, [tip]);

  return (
    <span
      ref={boxRef}
      role="tooltip"
      data-testid={testId}
      className="pointer-events-none fixed z-[100] whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[10.5px] leading-none font-extrabold text-white shadow-[0_10px_24px_-10px_rgba(15,23,42,0.75)]"
      style={{
        left: pos ? pos.left : Math.max(VIEWPORT_EDGE, tip.anchorX),
        top: tip.anchorY,
        transform: tip.placeBelow ? "translateY(0)" : "translateY(-100%)",
        visibility: pos ? "visible" : "hidden",
      }}
    >
      {tip.name}
      <span
        aria-hidden="true"
        className={`absolute h-1.5 w-1.5 -translate-x-1/2 rotate-45 bg-slate-900 ${
          tip.placeBelow ? "-top-[3px]" : "-bottom-[3px]"
        }`}
        style={{ left: pos ? pos.arrowLeft : "50%" }}
      />
    </span>
  );
}

/** 뱃지 이름 말풍선 툴팁 (body 포털 · z-[100] — 크루 상세 모달 z-[70]·CrewModal z-50 위 · whitespace-nowrap) */
export function BadgeNameTooltip({ tip, testId }: { tip: BadgeTip | null; testId?: string }) {
  if (!tip || typeof document === "undefined") return null;
  return createPortal(
    <BadgeTooltipBubble key={tip.id} tip={tip} testId={testId} />,
    document.body,
  );
}
