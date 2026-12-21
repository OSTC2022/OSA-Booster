"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { MemberNameButton } from "@/components/member-profile-modal";
import { loungeBadgeClass, loungeCategoryMeta } from "@/lib/lounge";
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
    category: "joint_run" | "race" | "tips" | "gear" | "free";
    title: string;
    content: string;
    pinned: boolean;
    created_at: string;
    updated_at: string;
  };
  author: { id: string | null; name: string; crewName: string | null; crewColor: string | null };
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
    setError(null);
    setBusy("like");
    try {
      const data = await api(`/api/lounge/posts/${post.id}/like`, "POST");
      setLiked(Boolean(data.liked));
      setLikeCount(Number(data.likeCount ?? 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setBusy(null);
    }
  }

  async function submitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentText.trim()) return;
    setError(null);
    setBusy("comment");
    try {
      const data = await api(`/api/lounge/posts/${post.id}/comments`, "POST", { content: commentText });
      setComments((prev) => [...prev, data.comment as CommentView]);
      setCommentText("");
    } catch (err) {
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
    setError(null);
    setBusy("pin");
    try {
      const data = await api(`/api/lounge/posts/${post.id}`, "PATCH", { pinned: !pinned });
      setPinned(Boolean(data.pinned));
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setBusy(null);
    }
  }

  async function deletePost() {
    if (!window.confirm("이 글을 삭제할까요? 댓글도 함께 삭제됩니다.")) return;
    setError(null);
    setBusy("delete");
    try {
      await api(`/api/lounge/posts/${post.id}`, "DELETE");
      router.push("/lounge");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/lounge" className="text-[12px] font-bold text-slate-400 hover:text-white">
          ← 크루허브 광장
        </Link>
        {loggedIn && (
          <Link href={`/lounge/new?category=${post.category}`} className="btn-ghost !px-3 !py-1.5 !text-[12px]">
            ✏️ 새 글
          </Link>
        )}
      </div>

      <article className="panel overflow-hidden p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
          <span className={`rounded-full border px-2.5 py-1 ${loungeBadgeClass(post.category)}`}>
            {meta.icon} {meta.label}
          </span>
          {pinned && (
            <span className="rounded-full bg-gold-400/15 px-2.5 py-1 text-gold-300">📌 상단 고정</span>
          )}
        </div>

        <h1 className="mt-3 text-2xl font-extrabold leading-snug tracking-tight text-white">
          {post.title}
        </h1>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-slate-400">
          {post.author_id ? (
            <MemberNameButton
              memberId={post.author_id}
              name={author.name}
              className="font-bold text-slate-100"
            />
          ) : (
            <span className="font-bold text-slate-200">{author.name}</span>
          )}
          {author.crewName && (
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{ background: `${author.crewColor ?? "#ff6a2a"}22`, color: author.crewColor ?? "#ff6a2a" }}
            >
              {author.crewName}
            </span>
          )}
          <span>{formatKstDateTime(post.created_at)}</span>
          {post.updated_at !== post.created_at && <span>· 수정됨</span>}
        </div>

        <div className="mt-4 whitespace-pre-wrap text-[14px] leading-relaxed text-slate-200">
          {post.content || "(내용 없음)"}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-4">
          {loggedIn ? (
            <button
              type="button"
              onClick={toggleLike}
              disabled={busy === "like"}
              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-[13px] font-bold transition-colors ${
                liked
                  ? "border-rose-400/50 bg-rose-500/15 text-rose-200"
                  : "border-white/15 bg-white/4 text-slate-200 hover:border-white/30"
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
        <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-3.5 py-2.5 text-[12px] text-red-200">
          {error}
        </div>
      )}

      <section className="panel p-5 sm:p-6">
        <h2 className="text-[15px] font-extrabold text-white">💬 댓글 {comments.length}</h2>
        {comments.length === 0 ? (
          <p className="py-5 text-center text-[12px] text-slate-400">
            첫 댓글을 남겨 다른 크루 러너와 인사를 나눠 보세요.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-white/6">
            {comments.map((c) => {
              const canDelete =
                loggedIn && (c.authorId === viewer.memberId || isPostAuthor || viewer.isPlatformAdmin);
              return (
                <li key={c.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[12px]">
                      {c.authorId ? (
                        <MemberNameButton memberId={c.authorId} name={c.authorName} className="font-bold text-white" />
                      ) : (
                        <span className="font-bold text-white">{c.authorName}</span>
                      )}
                      {c.authorCrewName && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            background: `${c.authorCrewColor ?? "#ff6a2a"}22`,
                            color: c.authorCrewColor ?? "#ff6a2a",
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
                        className="rounded-lg px-2 py-0.5 text-[11px] text-slate-400 hover:bg-white/8 hover:text-red-300"
                      >
                        삭제
                      </button>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[13px] text-slate-200">{c.content}</p>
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
          <div className="mt-4 rounded-xl border border-white/10 bg-white/4 px-3.5 py-3 text-[12px] text-slate-300">
            <Link
              href={`/login?next=${encodeURIComponent(`/lounge/${post.id}`)}`}
              className="font-bold text-ember-300 hover:underline"
            >
              로그인하고 댓글 쓰기 →
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
