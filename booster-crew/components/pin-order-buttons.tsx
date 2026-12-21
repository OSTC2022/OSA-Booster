"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** 크루방 상단 고정 글 순서 ▲/▼ 버튼 (크루장·운영진 전용) */
export function PinOrderButtons({
  crewId,
  postId,
  canUp,
  canDown,
  testIdPrefix = "room-pin",
}: {
  crewId: string;
  postId: string;
  canUp: boolean;
  canDown: boolean;
  testIdPrefix?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"up" | "down" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function move(direction: "up" | "down") {
    if (busy) return;
    setBusy(direction);
    setError(null);
    try {
      const res = await fetch("/api/room/posts/pin-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crewId, postId, direction }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "순서를 바꾸지 못했습니다.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "순서를 바꾸지 못했습니다.");
      setBusy(null);
    }
  }

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <div className="flex items-center gap-1" role="group" aria-label="상단 고정 순서 변경">
        <button
          type="button"
          data-testid={`${testIdPrefix}-up-${postId}`}
          aria-label="상단 고정 순서 위로"
          disabled={!canUp || busy != null}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void move("up");
          }}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-[11px] font-extrabold text-amber-700 transition hover:border-amber-300 hover:bg-amber-100 disabled:opacity-35"
        >
          {busy === "up" ? "…" : "▲"}
        </button>
        <button
          type="button"
          data-testid={`${testIdPrefix}-down-${postId}`}
          aria-label="상단 고정 순서 아래로"
          disabled={!canDown || busy != null}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void move("down");
          }}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-[11px] font-extrabold text-amber-700 transition hover:border-amber-300 hover:bg-amber-100 disabled:opacity-35"
        >
          {busy === "down" ? "…" : "▼"}
        </button>
      </div>
      {error ? <span className="text-[10px] font-semibold text-red-600">{error}</span> : null}
    </div>
  );
}
