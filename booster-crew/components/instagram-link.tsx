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

/**
 * 크루 인스타그램 아이콘 전용 버튼 — 등록된 크루에만 글자 없이 32×32 원형 아이콘 하나만 보여 준다.
 *  · 우측 상단 ⚙/↻ 와 같은 원형 화이트 버튼(h-8 w-8 aspect-square rounded-full) — frontActions 맨 왼쪽(⚙ 바로 왼쪽)
 *  · 클릭 시 새 탭(target="_blank" rel="noopener noreferrer")으로 크루 인스타그램 프로필을 연다
 *  · 인스타 미등록(handle 없음)이면 렌더링하지 않는다
 */
export function InstagramIconButton({
  handle,
  testId,
  className = "",
  stopPropagation = false,
}: {
  handle: string | null | undefined;
  testId?: string;
  className?: string;
  stopPropagation?: boolean;
}) {
  const clean = String(handle ?? "").trim().replace(/^@+/, "").toLowerCase();
  if (!clean) return null;
  return (
    <a
      href={instagramProfileUrl(clean)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="크루 인스타그램"
      title="인스타그램"
      data-testid={testId}
      onClick={(e) => {
        if (stopPropagation) e.stopPropagation();
      }}
      className={
        className ||
        "inline-flex h-8 w-8 shrink-0 aspect-square items-center justify-center rounded-full border border-white/80 bg-white/85 text-slate-600 shadow-[0_6px_16px_-10px_rgba(15,23,42,0.55)] backdrop-blur-sm transition hover:border-pink-300 hover:bg-white hover:text-pink-600 active:scale-95"
      }
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    </a>
  );
}
