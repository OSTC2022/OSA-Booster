"use client";

import { useState, type ReactNode } from "react";

/**
 * 3D 카드 플립 래퍼 (크루방 히어로 카드 · /home MY CREW · MY CARD · 프로필 모달 공용)
 *  · 앞면: 기존 카드 내용 (우측 상단 모서리 `↻ 사진` 버튼 — 로그인한 모든 회원 누구나 클릭 가능)
 *  · 뒷면: 사진(커버/프로필) 풀블리드 — 텍스트·지표 없이 사진만 (우측 상단 `↩ 앞면` 버튼)
 *  · 부모 요소에 CSS perspective 를 준다: className 에 `[perspective:1600px]`
 *  · testIdPrefix 로 요소별 testid 를 구분한다 (기본 room-hero → room-hero-flip 등 기존 크루방과 동일)
 */
export function RoomHeroFlip({
  front,
  back,
  testIdPrefix = "room-hero",
  className = "",
  innerClassName = "",
  frontClassName = "",
  backClassName = "",
  buttonLabel = "사진",
  backButtonLabel = "↩ 앞면",
  flipAriaLabel = "카드를 뒤집어 크루 커버 사진 보기",
  flipTitle = "뒤집어서 크루 단체사진(커버) 보기",
  backAriaLabel = "카드 앞면으로 돌아가기",
}: {
  front: ReactNode;
  back: ReactNode;
  /** testid 접두사 — `${prefix}-flip`, `${prefix}-flip-button`, `${prefix}-flip-back-button` 등 */
  testIdPrefix?: string;
  className?: string;
  innerClassName?: string;
  frontClassName?: string;
  backClassName?: string;
  buttonLabel?: string;
  backButtonLabel?: string;
  flipAriaLabel?: string;
  flipTitle?: string;
  backAriaLabel?: string;
}) {
  const [flipped, setFlipped] = useState(false);

  return (
    <div
      data-testid={`${testIdPrefix}-flip`}
      data-flipped={flipped ? "true" : "false"}
      className={`relative ${className}`}
    >
      <div
        className={`relative transition-transform duration-500 ease-out [transform-style:preserve-3d] ${
          flipped ? "[transform:rotateY(180deg)]" : "[transform:rotateY(0deg)]"
        } ${innerClassName}`}
      >
        {/* 앞면 */}
        <div
          data-testid={`${testIdPrefix}-front`}
          className={`relative [-webkit-backface-visibility:hidden] [backface-visibility:hidden] ${frontClassName}`}
        >
          {front}
          <button
            type="button"
            data-testid={`${testIdPrefix}-flip-button`}
            aria-label={flipAriaLabel}
            aria-pressed={flipped}
            title={flipTitle}
            onClick={() => setFlipped(true)}
            className="absolute top-1.5 right-1.5 z-20 inline-flex items-center gap-1 rounded-full border border-white/80 bg-white/85 px-2 py-1 text-[10.5px] leading-none font-extrabold whitespace-nowrap text-slate-600 shadow-[0_6px_16px_-10px_rgba(15,23,42,0.55)] backdrop-blur-sm transition hover:border-blue-300 hover:bg-white hover:text-blue-700 active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
            {buttonLabel}
          </button>
        </div>

        {/* 뒷면 — 사진 풀블리드 */}
        <div
          data-testid={`${testIdPrefix}-back`}
          className={`absolute inset-0 overflow-hidden [-webkit-backface-visibility:hidden] [backface-visibility:hidden] [transform:rotateY(180deg)] ${backClassName}`}
        >
          {back}
          <button
            type="button"
            data-testid={`${testIdPrefix}-flip-back-button`}
            aria-label={backAriaLabel}
            onClick={() => setFlipped(false)}
            className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 rounded-full border border-white/30 bg-slate-900/45 px-2.5 py-1 text-[10.5px] leading-none font-extrabold whitespace-nowrap text-white shadow-[0_6px_16px_-10px_rgba(15,23,42,0.75)] backdrop-blur-sm transition hover:bg-slate-900/65 active:scale-95"
          >
            {backButtonLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
