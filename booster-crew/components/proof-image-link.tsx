"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** 공식기록 기록증 사진 — 클릭하면 라이트박스(확대 모달)로 원본을 보여 준다 */
export function ProofImageLink({
  url,
  testId = "proof-image-link",
  label = "🖼️ 기록증",
}: {
  url: string;
  testId?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        data-testid={testId}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-blue-600 underline"
      >
        {label}
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              data-testid="proof-image-lightbox"
              role="dialog"
              aria-modal="true"
              aria-label="대회 기록증 사진 확대"
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-900/75 p-3 backdrop-blur-sm sm:p-6"
            >
              <div className="relative max-h-[90vh] max-w-[92vw]" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  data-testid="proof-image-lightbox-close"
                  aria-label="닫기"
                  onClick={() => setOpen(false)}
                  className="absolute -top-3 -right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[15px] font-extrabold text-slate-700 shadow-lg hover:bg-slate-100"
                >
                  ✕
                </button>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt="대회 기록증 사진"
                  className="max-h-[86vh] max-w-[90vw] rounded-2xl bg-white object-contain shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]"
                />
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
