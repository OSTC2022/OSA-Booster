"use client";

import { instagramProfileUrl } from "@/lib/account";

/**
 * 공개 인스타그램 아이디 배지/링크 — 누르면 바로 인스타그램 프로필이 새 탭으로 열린다.
 * 카드(버튼/링크) 안에 들어갈 때는 stopPropagation 으로 카드 클릭과의 충돌을 막는다.
 */
export function InstagramBadge({
  handle,
  className = "",
  testId,
  stopPropagation = false,
  prefix = "@",
}: {
  handle: string | null | undefined;
  className?: string;
  testId?: string;
  stopPropagation?: boolean;
  prefix?: string;
}) {
  const clean = String(handle ?? "").trim().replace(/^@+/, "").toLowerCase();
  if (!clean) return null;
  return (
    <a
      href={instagramProfileUrl(clean)}
      target="_blank"
      rel="noopener noreferrer"
      title={`인스타그램 @${clean} 열기`}
      data-testid={testId}
      onClick={(e) => {
        if (stopPropagation) e.stopPropagation();
      }}
      className={
        className ||
        "inline-flex items-center gap-1.5 rounded-full border border-pink-200 bg-pink-50 px-2.5 py-1 text-[11.5px] font-extrabold text-pink-600 transition-colors hover:bg-pink-100"
      }
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.9" fill="currentColor" stroke="none" />
      </svg>
      <span className="truncate">
        {prefix}
        {clean}
      </span>
    </a>
  );
}
