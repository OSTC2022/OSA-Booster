"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

/**
 * /me 2장 전환 카드 — [📐 페이스표 · VDOT] ↔ [🏃 러닝 기록 (N)]
 *  · 상단 세그먼트 탭 · 좌우 스와이프(터치/포인터) · 하단 점 인디케이터로 전환
 *  · 활성 카드만 흐름에 배치해 두 카드 높이가 달라도 빈 여백이 생기지 않는다.
 */
export function MeCardSlider({
  vdotCard,
  recordsCard,
  recordCount,
  active,
  onActiveChange,
}: {
  vdotCard: ReactNode;
  recordsCard: ReactNode;
  recordCount: number;
  /** 활성 카드 (0 = 페이스표·VDOT, 1 = 러닝 기록) — 부모가 소유해 ?tab=logs 진입 시 바로 러닝 기록으로 열 수 있게 한다 */
  active: 0 | 1;
  onActiveChange: (next: 0 | 1) => void;
}) {
  const [dir, setDir] = useState<1 | -1>(1);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ pointerId: number; x: number; y: number; locked: "x" | "y" | null; dx: number } | null>(
    null,
  );
  const suppressClick = useRef(false);

  function go(next: 0 | 1) {
    if (active === next) return;
    setDir(next > active ? 1 : -1);
    onActiveChange(next);
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, locked: null, dx: 0 };
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.locked) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      d.locked = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
      if (d.locked === "x") {
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* 포인터 캡처 미지원 환경 무시 */
        }
      }
    }
    if (d.locked !== "x") return;
    const atEdge = (active === 0 && dx > 0) || (active === 1 && dx < 0);
    const next = atEdge ? dx * 0.25 : dx;
    d.dx = next;
    setDragX(next);
  }

  function endDrag(e: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
    setDragX(0);
    if (d.locked !== "x") return;
    if (Math.abs(d.dx) > 10) {
      suppressClick.current = true;
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 80);
    }
    if (d.dx < -54 && active === 0) go(1);
    else if (d.dx > 54 && active === 1) go(0);
  }

  const tabs: { index: 0 | 1; id: string; label: string }[] = [
    { index: 0, id: "vdot", label: "📐 페이스표 · VDOT" },
    { index: 1, id: "records", label: `🏃 러닝 기록 (${recordCount})` },
  ];

  return (
    <section data-testid="me-card-slider" aria-roledescription="carousel" aria-label="훈련 페이스표와 러닝 기록 카드">
      <div
        role="tablist"
        aria-label="내 기록 카드 전환"
        data-testid="me-card-tabs"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") {
            e.preventDefault();
            go(1);
            document.getElementById("me-card-tab-1")?.focus();
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            go(0);
            document.getElementById("me-card-tab-0")?.focus();
          }
        }}
        className="mb-3 grid grid-cols-2 gap-1 rounded-2xl border border-sky-100 bg-sky-100/70 p-1"
      >
        {tabs.map((t) => {
          const selected = active === t.index;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`me-card-tab-${t.index}`}
              aria-selected={selected}
              aria-controls={`me-card-panel-${t.index}`}
              tabIndex={selected ? 0 : -1}
              data-testid={`me-tab-${t.id}`}
              onClick={() => go(t.index)}
              className={`min-w-0 truncate rounded-xl px-2 py-2 text-[12px] font-extrabold whitespace-nowrap transition-all sm:text-[13px] ${
                selected
                  ? "bg-white text-blue-700 shadow-[0_6px_16px_-12px_rgba(37,99,235,0.65)]"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div
        data-testid="me-card-viewport"
        className="overflow-hidden"
        style={{ touchAction: "pan-y" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(e) => {
          if (suppressClick.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <div
          key={active}
          role="tabpanel"
          id={`me-card-panel-${active}`}
          aria-labelledby={`me-card-tab-${active}`}
          data-testid={`me-card-slide-${active}`}
          className="will-change-transform"
          style={{
            transform: dragX !== 0 ? `translateX(${dragX}px)` : undefined,
            transition: dragging ? "none" : "transform 0.2s ease-out",
            animation:
              dragX === 0 && !dragging
                ? `${dir === 1 ? "me-card-in-right" : "me-card-in-left"} 0.24s cubic-bezier(0.22, 1, 0.36, 1) both`
                : undefined,
          }}
        >
          {active === 0 ? vdotCard : recordsCard}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-center gap-2" data-testid="me-card-dots">
        {tabs.map((t) => {
          const selected = active === t.index;
          return (
            <button
              key={t.id}
              type="button"
              aria-label={t.index === 0 ? "페이스표·VDOT 카드 보기" : "러닝 기록 카드 보기"}
              aria-pressed={selected}
              data-testid={`me-card-dot-${t.index}`}
              onClick={() => go(t.index)}
              className={`h-2 rounded-full transition-all ${
                selected ? "w-5 bg-blue-600" : "w-2 bg-slate-300 hover:bg-slate-400"
              }`}
            />
          );
        })}
      </div>
    </section>
  );
}
