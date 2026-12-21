"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { LOUNGE_CATEGORIES, isLoungeCategory } from "@/lib/lounge";

type Initial = { category?: string; title?: string; content?: string; pinned?: boolean };

export function LoungeForm({
  mode,
  postId,
  canPin,
  initialCategory,
  initial,
}: {
  mode: "create" | "edit";
  postId?: string;
  canPin: boolean;
  initialCategory?: string;
  initial?: Initial;
}) {
  const router = useRouter();
  const [category, setCategory] = useState(
    initial?.category ?? (initialCategory && isLoungeCategory(initialCategory) ? initialCategory : "free"),
  );
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [pinned, setPinned] = useState(initial?.pinned ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(mode === "edit" ? `/api/lounge/posts/${postId}` : "/api/lounge/posts", {
        method: mode === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, title, content, pinned: canPin ? pinned : false }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "저장하지 못했습니다.");
      }
      const post = data.post as { id: string };
      router.push(`/lounge/${post.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
        <Link href="/lounge" className="text-slate-400 hover:text-white">
          ← 크루허브 광장
        </Link>
        <span className="rounded-full bg-ember-500/15 px-2.5 py-1 text-ember-300">
          {mode === "edit" ? "글 수정" : "광장에 글 쓰기"}
        </span>
      </div>

      <form onSubmit={onSubmit} className="panel space-y-4 p-5 sm:p-6">
        <div>
          <span className="mb-2 block text-[12px] font-bold text-slate-300">게시판</span>
          <div className="flex flex-wrap gap-2">
            {LOUNGE_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`rounded-xl border px-3 py-2 text-[12px] font-bold transition-colors ${
                  category === c.id
                    ? "border-ember-500/70 bg-ember-500/15 text-white"
                    : "border-white/10 bg-white/3 text-slate-300 hover:border-white/25"
                }`}
              >
                {c.icon} {c.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {LOUNGE_CATEGORIES.find((c) => c.id === category)?.desc}
          </p>
        </div>

        <div>
          <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="lounge-title">
            제목
          </label>
          <input
            id="lounge-title"
            className="field"
            placeholder="다른 크루 러너들과 나누고 싶은 이야기를 적어 주세요"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="lounge-content">
            내용
          </label>
          <textarea
            id="lounge-content"
            className="field min-h-44"
            placeholder="내용을 입력하세요"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={5000}
          />
        </div>

        {canPin && (
          <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-slate-300">
            <input
              type="checkbox"
              className="h-4 w-4 accent-orange-500"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
            />
            📌 광장 상단 고정 (플랫폼 관리자)
          </label>
        )}

        {error && (
          <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 text-[12px] text-red-200">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Link href={mode === "edit" && postId ? `/lounge/${postId}` : "/lounge"} className="btn-ghost">
            취소
          </Link>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? "저장 중…" : mode === "edit" ? "수정 저장" : "광장에 올리기"}
          </button>
        </div>
      </form>
    </div>
  );
}
