"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";

/**
 * 홈 상단 듀얼 카드 — 데스크톱은 가로 나란히(2단 · 공식 인증 기록이 있으면 3단),
 * 모바일은 신용카드 넘기듯 좌우 스와이프(snap-x mandatory) + 하단 점 인디케이터로
 * 내 카드(첫 번째·기본) ↔ 내 크루 카드 ↔ (공식 인증 기록이 있는 회원만) 공식 인증 PB 카드 전환
 */
export function HomeDualCarousel({
  crewCard,
  myCard,
  officialPbCard,
}: {
  crewCard: ReactNode;
  myCard: ReactNode;
  officialPbCard?: ReactNode | null;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const slides: { id: string; label: string; node: ReactNode }[] = [
    { id: "my", label: "내 카드 보기", node: myCard },
    { id: "crew", label: "내 크루 카드 보기", node: crewCard },
    ...(officialPbCard ? [{ id: "official", label: "공식 인증 PB 카드 보기", node: officialPbCard }] : []),
  ];
  const slideCount = slides.length;

  const onScroll = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const width = el.clientWidth || 1;
    const next = Math.round(el.scrollLeft / width);
    setActive(Math.max(0, Math.min(next, 2)));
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
        data-slide-count={slideCount}
        aria-label="내 카드와 내 크루 카드, 공식 인증 PB 카드"
        className={`-mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:overflow-visible lg:px-0 lg:pb-0 ${
          slideCount === 3 ? "lg:grid lg:grid-cols-3" : "lg:grid lg:grid-cols-2"
        }`}
      >
        {slides.map((s, i) => (
          <div
            key={s.id}
            data-testid={`home-card-slide-${i}`}
            data-slide-id={s.id}
            className="flex w-full shrink-0 snap-center snap-always lg:w-auto lg:min-w-0"
          >
            {s.node}
          </div>
        ))}
      </section>
      <div className="mt-2.5 flex items-center justify-center gap-1.5 lg:hidden" data-testid="home-card-dots">
        {slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            aria-label={s.label}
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
