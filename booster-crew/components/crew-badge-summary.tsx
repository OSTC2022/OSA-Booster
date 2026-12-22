"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { BadgeEmblem } from "@/components/badge-emblem";
import { CrewBadgeBoard } from "@/components/crew-badge-board";
import { CrewModal } from "@/components/crew-modal";
import {
  countEarnedCrewBadges,
  pickTopEarnedCrewBadges,
  type CrewBadgeResult,
} from "@/lib/crew-badges";

type BadgeTip = {
  id: string;
  name: string;
  left: number;
  top: number;
  placeBelow: boolean;
  pinned: boolean;
};

/** 아이콘 위(공간이 부족하면 아래)에 뜨는 말풍선 툴봇 위치 — 뷰포트 안으로 좌우 보정 */
function badgeTipSpot(el: HTMLElement): { left: number; top: number; placeBelow: boolean } {
  const r = el.getBoundingClientRect();
  const placeBelow = r.top < 64;
  const half = 72;
  const left = Math.min(Math.max(r.left + r.width / 2, half), Math.max(half, window.innerWidth - half));
  return { left, top: placeBelow ? r.bottom + 8 : r.top - 8, placeBelow };
}

/**
 * MY CREW 카드 · 크루방 히어로 카드용 크루 뱃지 요약 (기본 접힘)
 *  · 대표 획득 크루 뱃지 최대 3개 — 메탈릭 엠블럼 아이콘만 나열(이름 텍스트 없음)
 *  · PC 마우스 호버 · 모바일 터치/클릭 시 해당 아이콘 위 말풍선 툴봇으로 뱃지 이름 표시
 *    (바깥 클릭 · 다른 뱃지 탭 · Escape 시 닫힘, body 포털이라 카드 overflow-hidden 에 잘리지 않음)
 *  · +N 버튼 · 전체 보기 › 를 누르면 31종 전체 보드 모달이 열린다 (렌더는 body 포털)
 */
export function CrewBadgeSummary({
  badges,
  testId = "crew-badge-summary",
  max = 3,
  className = "",
}: {
  badges: CrewBadgeResult[];
  testId?: string;
  max?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [tip, setTip] = useState<BadgeTip | null>(null);
  const tipButtonRef = useRef<HTMLButtonElement | null>(null);
  const total = countEarnedCrewBadges(badges);
  const top = pickTopEarnedCrewBadges(badges, max);
  const rest = total - top.length;

  useEffect(() => {
    if (!tip) return;
    function onDocPointerDown(e: PointerEvent) {
      const target = e.target as Node | null;
      if (target && tipButtonRef.current?.contains(target)) return;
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

  function showTip(b: CrewBadgeResult, btn: HTMLButtonElement, pinned: boolean) {
    tipButtonRef.current = btn;
    setTip({ id: b.id, name: b.name, ...badgeTipSpot(btn), pinned });
  }

  return (
    <div data-testid={testId} data-earned-count={total} data-total-count={badges.length} className={className}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-extrabold text-slate-500">
          크루 뱃지 <b className="text-blue-700">{total}</b> / {badges.length}
        </span>
        <button
          type="button"
          data-testid={`${testId}-view-all`}
          onClick={() => setOpen(true)}
          className="shrink-0 rounded text-[10.5px] font-extrabold text-blue-600 transition-colors hover:text-blue-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
        >
          전체 보기 ›
        </button>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        {top.length > 0 ? (
          top.map((b) => (
            <button
              key={b.id}
              type="button"
              data-testid={`${testId}-badge-${b.id}`}
              data-tier={b.tier}
              aria-label={b.name}
              onPointerEnter={(e) => {
                if (e.pointerType !== "mouse") return;
                if (tip?.pinned) return;
                showTip(b, e.currentTarget, false);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType !== "mouse") return;
                setTip((prev) => (prev && prev.id === b.id && !prev.pinned ? null : prev));
              }}
              onClick={(e) => {
                e.stopPropagation();
                const btn = e.currentTarget;
                if (tip && tip.id === b.id) {
                  if (tip.pinned) {
                    setTip(null);
                    return;
                  }
                  showTip(b, btn, true);
                  return;
                }
                showTip(b, btn, true);
              }}
              className="inline-flex h-8 w-8 shrink-0 aspect-square items-center justify-center rounded-full p-0 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 active:scale-95"
            >
              <BadgeEmblem badge={b} earned size={26} />
            </button>
          ))
        ) : (
          <span className="text-[10.5px] font-bold text-slate-400">아직 획득한 크루 뱃지가 없어요</span>
        )}
        {rest > 0 ? (
          <button
            type="button"
            data-testid={`${testId}-more`}
            aria-label={`크루 뱃지 ${rest}개 더 보기`}
            onClick={() => setOpen(true)}
            className="inline-flex h-8 w-8 shrink-0 aspect-square items-center justify-center rounded-full border border-slate-200 bg-slate-50 p-0 text-[10.5px] font-extrabold text-slate-500 transition-colors hover:border-blue-300 hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          >
            +{rest}
          </button>
        ) : null}
      </div>

      {tip && typeof document !== "undefined"
        ? createPortal(
            <span
              role="tooltip"
              data-testid={`${testId}-badge-tip`}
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
          )
        : null}

      {open && typeof document !== "undefined"
        ? createPortal(
            <CrewModal
              open={open}
              onOpenChange={setOpen}
              title="크루 뱃지 컬렉션"
              description="크루 실데이터로 자동 판정되는 단체 뱃지입니다. 뱃지를 누르면 조건과 진행 상황을 볼 수 있어요."
              maxWidthClass="max-w-xl"
              footer={
                <button
                  type="button"
                  className="btn-ghost !px-3.5 !py-2 !text-[12px]"
                  onClick={() => setOpen(false)}
                >
                  닫기
                </button>
              }
            >
              <div data-testid={`${testId}-modal`}>
                <CrewBadgeBoard badges={badges} embedded detailAsModal={false} />
              </div>
            </CrewModal>,
            document.body,
          )
        : null}
    </div>
  );
}
