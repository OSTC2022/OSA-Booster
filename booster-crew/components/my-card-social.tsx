"use client";

import { useState } from "react";

/**
 * /home MY CARD 하단 소셜 바 — ❤️ 좋아요 토글(낙관적 UI) + 받은 좋아요/팔로워 수.
 *  · 클릭 즉시 하트·카운트가 바뀌고, 실패할 때만 롤백한다.
 */
export function MyCardSocial({
  memberId,
  initialLikeCount,
  initialLikedByMe,
  subscriberCount,
  testIdPrefix = "home-my-card",
}: {
  memberId: string;
  initialLikeCount: number;
  initialLikedByMe: boolean;
  subscriberCount: number;
  /** testid 접두사 — `${prefix}-social`, `${prefix}-like`, `${prefix}-like-count`, `${prefix}-subscribers` */
  testIdPrefix?: string;
}) {
  const [liked, setLiked] = useState(initialLikedByMe);
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggleLike() {
    if (busy) return;
    const next = !liked;
    const prevCount = likeCount;
    setLiked(next);
    setLikeCount((c) => Math.max(0, c + (next ? 1 : -1)));
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/members/${memberId}/like`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "좋아요를 처리하지 못했습니다.");
      }
      setLiked(Boolean(data.liked));
      setLikeCount(Number(data.likeCount ?? 0));
    } catch (err) {
      setLiked(!next);
      setLikeCount(prevCount);
      setError(err instanceof Error ? err.message : "좋아요를 처리하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5" data-testid={`${testIdPrefix}-social`}>
      <button
        type="button"
        data-testid={`${testIdPrefix}-like`}
        aria-pressed={liked}
        disabled={busy}
        onClick={() => void toggleLike()}
        className={`inline-flex h-[30px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-extrabold leading-none transition-all active:scale-95 disabled:opacity-60 ${
          liked
            ? "border-rose-300 bg-rose-50 text-rose-600"
            : "border-sky-200 bg-white text-slate-700 hover:border-rose-200 hover:bg-rose-50/60 hover:text-rose-600"
        }`}
      >
        <span aria-hidden="true">{liked ? "❤️" : "🤍"}</span>
        좋아요
        <span data-testid={`${testIdPrefix}-like-count`} className="tabular-nums">
          {likeCount}
        </span>
      </button>
      <span
        data-testid={`${testIdPrefix}-subscribers`}
        className="inline-flex h-[30px] items-center gap-1 rounded-lg border border-sky-100 bg-sky-50/70 px-2.5 text-[11px] font-bold leading-none text-slate-600"
      >
        🔔 팔로워 <span className="tabular-nums text-blue-700">{subscriberCount}</span>명
      </span>
      {error ? <span className="text-[10.5px] font-bold text-rose-600">{error}</span> : null}
    </div>
  );
}
