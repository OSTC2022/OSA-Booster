"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** 크루방 게시글 관리 버튼 — 크루장·운영진 전용 (상단 고정/해제 · 공지 전환 · 삭제) */
export function RoomPostAdminActions({
  postId,
  pinned,
  category,
  testIdPrefix = "room-manage",
}: {
  postId: string;
  pinned: boolean;
  category: string;
  testIdPrefix?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"pin" | "notice" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 서버 refresh가 끝나기 전에도 버튼 라벨이 즉시 바뀌도록 낙관적 로컬 상태를 둔다
  const [localPinned, setLocalPinned] = useState(pinned);
  const [localCategory, setLocalCategory] = useState(category);
  useEffect(() => setLocalPinned(pinned), [pinned]);
  useEffect(() => setLocalCategory(category), [category]);
  const isPinned = localPinned;
  const isNotice = localCategory === "notice";

  async function request(url: string, method: string, body?: Record<string, unknown>) {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || data.ok !== true) {
      throw new Error(typeof data.error === "string" ? data.error : "요청을 처리하지 못했습니다.");
    }
    return data;
  }

  async function togglePin() {
    if (busy) return;
    setBusy("pin");
    setError(null);
    try {
      await request(`/api/room/posts/${postId}`, "PATCH", { pinned: !localPinned });
      setLocalPinned(!localPinned);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "상단 고정을 변경하지 못했습니다.");
    } finally {
      setBusy(null);
    }
  }

  async function toggleNotice() {
    if (busy) return;
    setBusy("notice");
    setError(null);
    try {
      const nextCategory = isNotice ? "training" : "notice";
      await request(`/api/room/posts/${postId}`, "PATCH", { category: nextCategory });
      setLocalCategory(nextCategory);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "공지 전환을 처리하지 못했습니다.");
    } finally {
      setBusy(null);
    }
  }

  async function deletePost() {
    if (busy) return;
    if (!window.confirm("이 글을 삭제할까요? 댓글도 함께 삭제됩니다.")) return;
    setBusy("delete");
    setError(null);
    try {
      await request(`/api/room/posts/${postId}`, "DELETE");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "삭제하지 못했습니다.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1" onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center justify-end gap-1" role="group" aria-label="게시글 관리">
        <button
          type="button"
          data-testid={`${testIdPrefix}-pin-${postId}`}
          disabled={busy != null}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void togglePin();
          }}
          className={`rounded-lg border px-2 py-1 text-[10.5px] font-extrabold transition disabled:opacity-40 ${
            pinned
              ? "border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-200"
              : "border-amber-200 bg-amber-50 text-amber-700 hover:border-amber-300 hover:bg-amber-100"
          }`}
        >
          {busy === "pin" ? "…" : isPinned ? "📌 고정 해제" : "📌 상단 고정"}
        </button>
        <button
          type="button"
          data-testid={`${testIdPrefix}-notice-${postId}`}
          disabled={busy != null}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void toggleNotice();
          }}
          className={`rounded-lg border px-2 py-1 text-[10.5px] font-extrabold transition disabled:opacity-40 ${
            isNotice
              ? "border-red-300 bg-red-100 text-red-700 hover:bg-red-200"
              : "border-red-200 bg-red-50 text-red-600 hover:border-red-300 hover:bg-red-100"
          }`}
        >
          {busy === "notice" ? "…" : isNotice ? "📢 공지 해제" : "📢 공지 전환"}
        </button>
        <button
          type="button"
          data-testid={`${testIdPrefix}-delete-${postId}`}
          disabled={busy != null}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void deletePost();
          }}
          className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10.5px] font-extrabold text-rose-600 transition hover:border-rose-300 hover:bg-rose-100 disabled:opacity-40"
        >
          {busy === "delete" ? "…" : "🗑️ 삭제"}
        </button>
      </div>
      {error ? <span className="text-[10px] font-semibold text-red-600">{error}</span> : null}
    </div>
  );
}
