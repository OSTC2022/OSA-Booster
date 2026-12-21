"use client";

import { useEffect, useState } from "react";

/** 게시글 사진 갤러리 — 썸네일 클릭 시 전체 화면 확대(클릭 확대 갤러리) */
export function ImageGallery({ images, altPrefix = "첨부 사진" }: { images: string[]; altPrefix?: string }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const list = Array.isArray(images) ? images.filter((u) => typeof u === "string" && u.trim()) : [];

  useEffect(() => {
    if (openIndex === null) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenIndex(null);
      if (e.key === "ArrowRight") setOpenIndex((cur) => (cur === null ? cur : (cur + 1) % list.length));
      if (e.key === "ArrowLeft") setOpenIndex((cur) => (cur === null ? cur : (cur - 1 + list.length) % list.length));
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openIndex, list.length]);

  if (list.length === 0) return null;

  const current = openIndex !== null ? list[openIndex] : null;

  return (
    <div data-testid="image-gallery" className="mt-4">
      <div
        className={`grid gap-2 ${
          list.length === 1 ? "max-w-sm grid-cols-1" : list.length === 2 ? "grid-cols-2" : "grid-cols-3 sm:grid-cols-4"
        }`}
      >
        {list.map((url, index) => (
          <button
            key={`${url}-${index}`}
            type="button"
            data-testid={`gallery-thumb-${index}`}
            aria-label={`${altPrefix} ${index + 1} 크게 보기`}
            onClick={() => setOpenIndex(index)}
            className="group relative aspect-square overflow-hidden rounded-xl border border-sky-100 bg-sky-50"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={`${altPrefix} ${index + 1}`}
              className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
            />
            <span className="pointer-events-none absolute bottom-1.5 right-1.5 rounded-full bg-slate-900/65 px-1.5 py-0.5 text-[10px] font-bold text-white">
              🔍 확대
            </span>
          </button>
        ))}
      </div>

      {current !== null && openIndex !== null ? (
        <div
          data-testid="image-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`${altPrefix} 확대 보기`}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenIndex(null);
          }}
        >
          <div className="relative flex max-h-full w-full max-w-4xl flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              data-testid="lightbox-img"
              src={current}
              alt={`${altPrefix} ${openIndex + 1} 확대`}
              className="max-h-[82vh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
            <div className="mt-3 flex items-center gap-3">
              {list.length > 1 ? (
                <button
                  type="button"
                  data-testid="lightbox-prev"
                  aria-label="이전 사진"
                  onClick={() => setOpenIndex((openIndex - 1 + list.length) % list.length)}
                  className="rounded-full border border-white/30 bg-white/10 px-3.5 py-1.5 text-[13px] font-bold text-white hover:bg-white/20"
                >
                  ‹ 이전
                </button>
              ) : null}
              <span className="text-[12px] font-bold tabular-nums text-white/90">
                {openIndex + 1} / {list.length}
              </span>
              {list.length > 1 ? (
                <button
                  type="button"
                  data-testid="lightbox-next"
                  aria-label="다음 사진"
                  onClick={() => setOpenIndex((openIndex + 1) % list.length)}
                  className="rounded-full border border-white/30 bg-white/10 px-3.5 py-1.5 text-[13px] font-bold text-white hover:bg-white/20"
                >
                  다음 ›
                </button>
              ) : null}
            </div>
            <button
              type="button"
              data-testid="lightbox-close"
              aria-label="확대 보기 닫기"
              onClick={() => setOpenIndex(null)}
              className="absolute -top-2 right-0 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-white/15 text-[15px] font-bold text-white hover:bg-white/25 sm:-right-2 sm:-top-2"
            >
              ✕
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
