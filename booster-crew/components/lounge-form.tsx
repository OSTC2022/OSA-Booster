"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { BackButton } from "@/components/back-button";
import { ImageUploader } from "@/components/image-uploader";
import { LOUNGE_CATEGORIES, isLoungeCategory } from "@/lib/lounge";

type Initial = {
  category?: string;
  title?: string;
  content?: string;
  pinned?: boolean;
  images?: string[];
};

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
  const categories = LOUNGE_CATEGORIES.filter((c) => !c.adminOnly || canPin);
  const initialCat =
    initial?.category && isLoungeCategory(initial.category) && (initial.category !== "notice" || canPin)
      ? initial.category
      : initialCategory && isLoungeCategory(initialCategory) && (initialCategory !== "notice" || canPin)
        ? initialCategory
        : "question";
  const [category, setCategory] = useState(initialCat);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [images, setImages] = useState<string[]>(initial?.images ?? []);
  const [pinned, setPinned] = useState(Boolean(initial?.pinned) || initial?.category === "notice");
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
        body: JSON.stringify({
          category,
          title,
          content,
          images,
          pinned: canPin ? (category === "notice" ? true : pinned) : false,
        }),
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
        <BackButton fallbackHref="/lounge?tab=feed" testId="lounge-form-back" />
        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-600">
          {mode === "edit" ? "글 수정" : "광장에 글 쓰기"}
        </span>
      </div>

      <form onSubmit={onSubmit} className="panel space-y-4 p-5 sm:p-6">
        <div>
          <span className="mb-2 block text-[12px] font-bold text-slate-700">말머리</span>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCategory(c.id);
                  if (c.id === "notice") setPinned(true);
                }}
                className={`rounded-xl border px-3 py-2 text-[12px] font-bold transition-colors ${
                  category === c.id
                    ? c.id === "notice"
                      ? "border-red-400 bg-red-50 text-red-600"
                      : "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-sky-100 bg-sky-50 text-slate-700 hover:border-sky-300"
                }`}
              >
                {c.icon} {c.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {LOUNGE_CATEGORIES.find((c) => c.id === category)?.desc}
            {category === "notice" ? " · 공지는 목록 최상단에 고정되어 표시됩니다." : ""}
          </p>
        </div>

        <div>
          <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="lounge-title">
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
          <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="lounge-content">
            내용
          </label>
          <textarea
            id="lounge-content"
            className="field min-h-44"
            placeholder="내용을 입력하세요 (유튜브 주소를 넣으면 본문에 자동 미리보기로 보여요)"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={5000}
          />
        </div>

        <div className="rounded-xl border border-sky-100 bg-sky-50/40 p-3">
          <ImageUploader value={images} onChange={setImages} />
        </div>

        {canPin && category !== "notice" && (
          <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-slate-700">
            <input
              type="checkbox"
              className="h-4 w-4 accent-blue-600"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
            />
            📌 상단 고정 (플랫폼 총관리자)
          </label>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-600">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Link href={mode === "edit" && postId ? `/lounge/${postId}` : "/lounge?tab=feed"} className="btn-ghost">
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
