"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ContentBody } from "@/components/content-body";
import { ImageGallery } from "@/components/image-gallery";
import { MemberNameButton } from "@/components/member-profile-modal";
import { loungeBadgeClass, loungeCategoryMeta, type LoungeCategory } from "@/lib/lounge";
import { formatKstDateTime, formatKstShort } from "@/lib/room";

type CommentView = {
  id: string;
  authorId: string | null;
  authorName: string;
  authorCrewName: string | null;
  authorCrewColor: string | null;
  content: string;
  createdAt: string;
};

type Props = {
  post: {
    id: string;
    author_id: string | null;
    category: LoungeCategory;
    title: string;
    content: string;
    pinned: boolean;
    pin_order?: number;
    images?: string[];
    view_count?: number;
    created_at: string;
    updated_at: string;
  };
  author: {
    id: string | null;
    name: string;
    crewName: string | null;
    crewColor: string | null;
    avatarUrl?: string | null;
  };
  comments: CommentView[];
  likeCount: number;
  likedByMe: boolean;
  viewer: { memberId: string | null; isPlatformAdmin: boolean };
};

export function LoungeDetail({
  post,
  author,
  comments: initialComments,
  likeCount: initialLikeCount,
  likedByMe: initialLiked,
  viewer,
}: Props) {
  const router = useRouter();
  const meta = loungeCategoryMeta(post.category);

  const [liked, setLiked] = useState(initialLiked);
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [comments, setComments] = useState(initialComments);
  const [commentText, setCommentText] = useState("");
  const [pinned, setPinned] = useState(post.pinned);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const loggedIn = Boolean(viewer.memberId);
  const isPostAuthor = Boolean(viewer.memberId && post.author_id === viewer.memberId);
  const canManage = loggedIn && (isPostAuthor || viewer.isPlatformAdmin);
  const isNotice = post.category === "notice";

  async function api(url: string, method: string, body?: Record<string, unknown>) {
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

  async function toggleLike() {
    // 낙관적 반영 — 서버 응답을 기다리지 않고 추천 하트가 즉시 바뀐다
    const next = !liked;
    const prevCount = likeCount;
    setLiked(next);
    setLikeCount((c) => Math.max(0, c + (next ? 1 : -1)));
    setError(null);
    try {
      const data = await api(`/api/lounge/posts/${post.id}/like`, "POST");
      setLiked(Boolean(data.liked));
      setLikeCount(Number(data.likeCount ?? 0));
    } catch (err) {
      setLiked(!next);
      setLikeCount(prevCount);
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    }
  }

  async function submitComment(e: React.FormEvent) {
    e.preventDefault();
    const content = commentText.trim();
    if (!content) return;
    setError(null);
    // 낙관적 반영 — 입력한 댓글이 즉시 목록에 보이고 입력창을 바로 비운다
    const tempId = `tmp-${Date.now()}`;
    const tempComment: CommentView = {
      id: tempId,
      authorId: viewer.memberId,
      authorName: "크루원",
      authorCrewName: null,
      authorCrewColor: null,
      content,
      createdAt: new Date().toISOString(),
    };
    setComments((prev) => [...prev, tempComment]);
    setCommentText("");
    setBusy("comment");
    try {
      const data = await api(`/api/lounge/posts/${post.id}/comments`, "POST", { content });
      const c = data.comment as CommentView;
      setComments((prev) => prev.map((x) => (x.id === tempId ? c : x)));
    } catch (err) {
      setComments((prev) => prev.filter((x) => x.id !== tempId));
      setCommentText(content);
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setBusy(null);
    }
  }

  async function deleteComment(commentId: string) {
    if (!window.confirm("이 댓글을 삭제할까요?")) return;
    setError(null);
    try {
      await api(`/api/lounge/posts/${post.id}/comments?commentId=${encodeURIComponent(commentId)}`, "DELETE");
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    }
  }

  async function togglePin() {
    const next = !pinned;
    setPinned(next); // 즉시 반영
    setError(null);
    try {
      const data = await api(`/api/lounge/posts/${post.id}`, "PATCH", { pinned: next });
      setPinned(Boolean(data.pinned));
      router.refresh();
    } catch (err) {
      setPinned(!next);
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    }
  }

  async function deletePost() {
    if (!window.confirm("이 글을 삭제할까요? 댓글도 함께 삭제됩니다.")) return;
    setError(null);
    setBusy("delete");
    try {
      await api(`/api/lounge/posts/${post.id}`, "DELETE");
      router.push("/lounge?tab=feed");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4" data-testid="lounge-detail-page">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/lounge?tab=feed"
          data-testid="lounge-back-list"
          className="inline-flex items-center gap-1 rounded-xl border border-sky-100 bg-white px-3 py-1.5 text-[12px] font-bold text-slate-600 transition-colors hover:border-sky-300 hover:text-blue-700"
        >
          ← 목록으로
        </Link>
        {loggedIn && (
          <Link href={`/lounge/new?category=${post.category}`} className="btn-ghost !px-3 !py-1.5 !text-[12px]">
            ✏️ 새 글
          </Link>
        )}
      </div>

      <article className="panel overflow-hidden p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          {isNotice ? (
            <span className="rounded-full bg-red-500 px-2.5 py-1 text-[11px] font-extrabold text-white">
              [공지]
            </span>
          ) : (
            <span className={`rounded-full border px-2.5 py-1 ${loungeBadgeClass(post.category)}`}>
              {meta.icon} {meta.label}
            </span>
          )}
          {pinned && (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">📌 상단 고정</span>
          )}
        </div>

        <h1 className="mt-3 text-2xl font-extrabold leading-snug tracking-tight text-slate-900">
          {post.title}
        </h1>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-slate-500">
          {post.author_id ? (
            <MemberNameButton memberId={post.author_id} name={author.name} avatarUrl={author.avatarUrl ?? null} className="font-bold text-slate-800" />
          ) : (
            <span className="font-bold text-slate-800">{author.name}</span>
          )}
          {author.crewName && (
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{ background: `${author.crewColor ?? "#2563eb"}22`, color: author.crewColor ?? "#2563eb" }}
            >
              {author.crewName}
            </span>
          )}
          <span>{formatKstDateTime(post.created_at)}</span>
          {post.updated_at !== post.created_at && <span>· 수정됨</span>}
          {typeof post.view_count === "number" ? <span>· 조회 {post.view_count}</span> : null}
        </div>

        <div className="mt-4">
          <ContentBody content={post.content} />
        </div>
        <ImageGallery images={post.images ?? []} altPrefix="광장 사진" />

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-sky-100 pt-4">
          {loggedIn ? (
            <button
              type="button"
              onClick={toggleLike}
              disabled={busy === "like"}
              data-testid="lounge-detail-like-btn"
              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-[13px] font-bold transition-colors ${
                liked
                  ? "border-rose-300 bg-rose-50 text-rose-600"
                  : "border-sky-200 bg-sky-50 text-slate-800 hover:border-sky-300"
              }`}
            >
              {liked ? "❤️" : "🤍"} 응원 {likeCount}
            </button>
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(`/lounge/${post.id}`)}`}
              className="btn-ghost !py-2 !text-[12px]"
            >
              🤍 응원 {likeCount} · 로그인하고 응원하기
            </Link>
          )}

          {canManage && (
            <div className="flex flex-wrap items-center gap-2">
              {viewer.isPlatformAdmin && (
                <button
                  type="button"
                  data-testid="lounge-detail-pin-btn"
                  onClick={togglePin}
                  disabled={busy === "pin"}
                  className="btn-ghost !px-3 !py-1.5 !text-[12px]"
                >
                  {pinned ? "📌 고정 해제" : "📌 상단 고정"}
                </button>
              )}
              <Link href={`/lounge/${post.id}/edit`} className="btn-ghost !px-3 !py-1.5 !text-[12px]">
                수정
              </Link>
              <button
                type="button"
                onClick={deletePost}
                disabled={busy === "delete"}
                className="btn-danger !px-3 !py-1.5 !text-[12px]"
              >
                삭제
              </button>
            </div>
          )}
        </div>
      </article>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12px] text-red-600">
          {error}
        </div>
      )}

      <section className="panel p-5 sm:p-6">
        <h2 className="text-[15px] font-extrabold text-slate-900">💬 댓글 {comments.length}</h2>
        {comments.length === 0 ? (
          <p className="py-5 text-center text-[12px] text-slate-500">
            첫 댓글을 남겨 다른 크루 러너와 인사를 나눠 보세요.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-sky-100">
            {comments.map((c) => {
              const canDelete =
                loggedIn && (c.authorId === viewer.memberId || isPostAuthor || viewer.isPlatformAdmin);
              return (
                <li key={c.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      {c.authorId ? (
                        <MemberNameButton memberId={c.authorId} name={c.authorName} className="font-bold text-slate-900" />
                      ) : (
                        <span className="font-bold text-slate-900">{c.authorName}</span>
                      )}
                      {c.authorCrewName && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            background: `${c.authorCrewColor ?? "#2563eb"}22`,
                            color: c.authorCrewColor ?? "#2563eb",
                          }}
                        >
                          {c.authorCrewName}
                        </span>
                      )}
                      <span className="text-slate-500">{formatKstShort(c.createdAt)}</span>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => deleteComment(c.id)}
                        className="rounded-lg px-2 py-0.5 text-[11px] text-slate-500 hover:bg-sky-50 hover:text-red-600"
                      >
                        삭제
                      </button>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[13px] text-slate-800">{c.content}</p>
                </li>
              );
            })}
          </ul>
        )}

        {loggedIn ? (
          <form onSubmit={submitComment} className="mt-4 space-y-2">
            <textarea
              className="field min-h-20"
              placeholder="댓글을 입력하세요"
              aria-label="댓글 입력"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              maxLength={1000}
            />
            <div className="flex justify-end">
              <button type="submit" className="btn-primary !py-2 !text-[13px]" disabled={busy === "comment"}>
                {busy === "comment" ? "등록 중…" : "댓글 등록"}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 rounded-xl border border-sky-100 bg-sky-50 px-3.5 py-3 text-[12px] text-slate-700">
            <Link
              href={`/login?next=${encodeURIComponent(`/lounge/${post.id}`)}`}
              className="font-bold text-blue-600 hover:underline"
            >
              로그인하고 댓글 쓰기 →
            </Link>
          </div>
        )}
      </section>

      <div className="pb-2 text-center">
        <Link
          href="/lounge?tab=feed"
          data-testid="lounge-back-list-bottom"
          className="inline-flex items-center gap-1 rounded-xl border border-sky-100 bg-white px-4 py-2 text-[12.5px] font-bold text-slate-600 transition-colors hover:border-sky-300 hover:text-blue-700"
        >
          ← 목록으로 돌아가기
        </Link>
      </div>
    </div>
  );
}
