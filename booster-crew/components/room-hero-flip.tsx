"use client";

import { useState, type ReactNode } from "react";

/**
 * 크루방 히어로 카드 3D 플립 래퍼
 *  · 앞면: 기존 히어로 카드 내용 (우측 상단 모서리 `↻ 사진` 버튼)
 *  · 뒷면: 크루 단체사진(커버 이미지) 풀블리드 — 텍스트·지표 없이 사진만 (우측 상단 `↩ 앞면` 버튼)
 *  · 부모(section)에 CSS perspective 를 준다: className 에 `[perspective:1600px]`
 */
export function RoomHeroFlip({
  front,
  back,
}: {
  front: ReactNode;
  back: ReactNode;
}) {
  const [flipped, setFlipped] = useState(false);

  return (
    <div
      data-testid="room-hero-flip"
      data-flipped={flipped ? "true" : "false"}
      className="relative"
    >
      <div
        className={`relative transition-transform duration-500 ease-out [transform-style:preserve-3d] ${
          flipped ? "[transform:rotateY(180deg)]" : "[transform:rotateY(0deg)]"
        }`}
      >
        {/* 앞면 */}
        <div
          data-testid="room-hero-front"
          className="relative [-webkit-backface-visibility:hidden] [backface-visibility:hidden]"
        >
          {front}
          <button
            type="button"
            data-testid="room-hero-flip-button"
            aria-label="카드를 뒤집어 크루 커버 사진 보기"
            aria-pressed={flipped}
            title="뒤집어서 크루 단체사진(커버) 보기"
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
            사진
          </button>
        </div>

        {/* 뒷면 — 커버 사진 풀블리드 */}
        <div
          data-testid="room-hero-back"
          className="absolute inset-0 overflow-hidden [-webkit-backface-visibility:hidden] [backface-visibility:hidden] [transform:rotateY(180deg)]"
        >
          {back}
          <button
            type="button"
            data-testid="room-hero-flip-back-button"
            aria-label="카드 앞면으로 돌아가기"
            onClick={() => setFlipped(false)}
            className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 rounded-full border border-white/30 bg-slate-900/45 px-2.5 py-1 text-[10.5px] leading-none font-extrabold whitespace-nowrap text-white shadow-[0_6px_16px_-10px_rgba(15,23,42,0.75)] backdrop-blur-sm transition hover:bg-slate-900/65 active:scale-95"
          >
            ↩ 앞면
          </button>
        </div>
      </div>
    </div>
  );
}
