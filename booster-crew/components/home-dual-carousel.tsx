"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";

/**
 * 홈 상단 듀얼 카드 — 데스크톱은 가로 2단(왼쪽 MY CARD · 오른쪽 MY CREW),
 * 모바일은 신용카드 넘기듯 좌우 스와이프(snap-x mandatory) + 하단 점 인디케이터로
 * 내 카드(첫 번째·기본) ↔ 내 크루 카드 전환
 */
export function HomeDualCarousel({
  crewCard,
  myCard,
}: {
  crewCard: ReactNode;
  myCard: ReactNode;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const onScroll = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const width = el.clientWidth || 1;
    const next = Math.round(el.scrollLeft / width);
    setActive(next <= 0 ? 0 : 1);
  }, []);

  function goTo(index: number) {
    const el = scrollerRef.current;
    if (!el) return;
    const width = el.clientWidth;
    el.scrollTo({ left: width * index, behavior: "smooth" });
    setActive(index);
  }

  return (
    <div className="relative">
      <section
        ref={scrollerRef}
        onScroll={onScroll}
        data-testid="home-dual-cards"
        aria-label="내 카드와 내 크루 카드"
        className="-mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0 lg:pb-0"
      >
        <div
          data-testid="home-card-slide-0"
          className="flex w-full shrink-0 snap-center snap-always lg:w-auto lg:min-w-0"
        >
          {myCard}
        </div>
        <div
          data-testid="home-card-slide-1"
          className="flex w-full shrink-0 snap-center snap-always lg:w-auto lg:min-w-0"
        >
          {crewCard}
        </div>
      </section>
      <div className="mt-2.5 flex items-center justify-center gap-1.5 lg:hidden" data-testid="home-card-dots">
        {[0, 1].map((i) => (
          <button
            key={i}
            type="button"
            aria-label={i === 0 ? "내 카드 보기" : "내 크루 카드 보기"}
            aria-pressed={active === i}
            data-testid={`home-card-dot-${i}`}
            onClick={() => goTo(i)}
            className={`h-2 rounded-full transition-all ${
              active === i ? "w-5 bg-blue-600" : "w-2 bg-slate-300 hover:bg-slate-400"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
