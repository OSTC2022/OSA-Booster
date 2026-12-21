"use client";

import Link from "next/link";
import { useState } from "react";

import { CrewModal } from "@/components/crew-modal";
import { loungeBadgeClass, loungeCategoryMeta } from "@/lib/lounge";
import type { LoungeBoardData, LoungePostSummary } from "@/lib/lounge-data";
import { formatKstShort } from "@/lib/room";

type Viewer = { memberId: string | null; isPlatformAdmin: boolean };

type LoungeDetailResponse = {
  post: {
    id: string;
    author_id: string | null;
    category: string;
    title: string;
    content: string;
    pinned: boolean;
    view_count: number;
    created_at: string;
    updated_at: string;
  };
  author: { id: string | null; name: string; crewName: string | null; crewColor: string | null };
  comments: {
    id: string;
    authorId: string | null;
    authorName: string;
    authorCrewName: string | null;
    authorCrewColor: string | null;
    content: string;
    createdAt: string;
  }[];
  likeCount: number;
  likedByMe: boolean;
  viewer: Viewer;
};

function formatDateOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}.${get("month")}.${get("day")}`;
}

function pageHref(category: string | null, q: string, page: number): string {
  const params = new URLSearchParams();
  params.set("tab", "feed");
  if (category) params.set("category", category);
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  return `/lounge?${params.toString()}`;
}

function pageNumbers(current: number, totalPages: number): (number | "...")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const nums = new Set<number>([1, totalPages, current - 1, current, current + 1]);
  const sorted = [...nums].filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b);
  const out: (number | "...")[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push("...");
    out.push(sorted[i]);
  }
  return out;
}

export function LoungeBoard({
  initialData,
  viewer,
  category,
  q,
}: {
  initialData: LoungeBoardData;
  viewer: Viewer;
  category: string | null;
  q: string;
}) {
  const [posts, setPosts] = useState<LoungePostSummary[]>(initialData.posts);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<LoungeDetailResponse | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const { page, totalPages, total, pageSize } = initialData;

  function patchPost(id: string, patch: Partial<LoungePostSummary>) {
    setPosts((cur) => cur.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  async function openPost(post: LoungePostSummary) {
    setDetailOpen(true);
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    setCommentText("");
    try {
      const res = await fetch(`/api/lounge/posts/${post.id}`, { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "글을 불러오지 못했습니다.");
      }
      const next = data as unknown as LoungeDetailResponse;
      setDetail(next);
      patchPost(post.id, { view_count: next.post.view_count });
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "글을 불러오지 못했습니다.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function toggleLike() {
    if (!detail) return;
    if (!viewer.memberId) return;
    setBusy("like");
    try {
      const res = await fetch(`/api/lounge/posts/${detail.post.id}/like`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "응원하기에 실패했습니다.");
      }
      const liked = Boolean(data.liked);
      const likeCount = Number(data.likeCount ?? 0);
      setDetail((cur) => (cur ? { ...cur, likedByMe: liked, likeCount } : cur));
      patchPost(detail.post.id, { likeCount });
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "응원하기에 실패했습니다.");
    } finally {
      setBusy(null);
    }
  }

  async function submitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    const content = commentText.trim();
    if (!content) {
      setDetailError("댓글 내용을 입력해 주세요.");
      return;
    }
    setBusy("comment");
    setDetailError(null);
    try {
      const res = await fetch(`/api/lounge/posts/${detail.post.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "댓글을 저장하지 못했습니다.");
      }
      const comment = data.comment as LoungeDetailResponse["comments"][number];
      setDetail((cur) => (cur ? { ...cur, comments: [...cur.comments, comment] } : cur));
      patchPost(detail.post.id, { commentCount: detail.comments.length + 1 });
      setCommentText("");
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "댓글을 저장하지 못했습니다.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="panel overflow-hidden" data-testid="lounge-board">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-extrabold text-slate-900">📋 커뮤니티 게시판</h2>
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-slate-500">
            전체 {total}개
          </span>
        </div>
        <span className="text-[11px] text-slate-400">페이지당 {pageSize}개 · {page}/{totalPages} 페이지</span>
      </div>

      {posts.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-[15px] font-bold text-slate-900">
            {q ? "검색 결과가 없습니다." : category ? "이 게시판에 아직 글이 없습니다." : "아직 광장에 글이 없습니다."}
          </p>
          <p className="mt-1 text-[12.5px] text-slate-500">
            {q ? "다른 검색어로 찾아보거나 전체 게시판을 확인해 보세요." : "첫 글을 남겨 다른 크루 러너들과 교류를 시작해 보세요."}
          </p>
          {viewer.memberId && (
            <Link href={`/lounge/new${category ? `?category=${category}` : ""}`} className="btn-primary mt-4">
              ✏️ 첫 글 쓰기
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* 데스크톱 게시판 표 */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[760px] text-left text-[12.5px]">
              <thead className="bg-sky-50/70 text-[11px] text-slate-500">
                <tr className="border-b border-sky-100">
                  <th className="w-14 px-3 py-2 text-center font-bold">번호</th>
                  <th className="w-24 px-2 py-2 text-center font-bold">말머리</th>
                  <th className="px-3 py-2 font-bold">제목</th>
                  <th className="w-36 px-3 py-2 font-bold">작성자</th>
                  <th className="w-14 px-2 py-2 text-center font-bold">조회</th>
                  <th className="w-14 px-2 py-2 text-center font-bold">추천</th>
                  <th className="w-24 px-3 py-2 text-center font-bold">작성일</th>
                </tr>
              </thead>
              <tbody>
                {posts.map((post, index) => {
                  const meta = loungeCategoryMeta(post.category);
                  const number = total - (page - 1) * pageSize - index;
                  return (
                    <tr
                      key={post.id}
                      data-testid={`lounge-row-${post.id}`}
                      className="border-b border-sky-50 transition-colors hover:bg-sky-50/40"
                    >
                      <td className="px-3 py-2.5 text-center text-[11.5px] tabular-nums text-slate-400">
                        {post.pinned ? "📌" : number > 0 ? number : "-"}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <span className={`inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${loungeBadgeClass(post.category)}`}>
                          {meta.icon} {meta.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          data-testid={`lounge-title-${post.id}`}
                          onClick={() => void openPost(post)}
                          className="block max-w-full truncate text-left text-[13px] font-bold text-slate-900 hover:text-blue-700 hover:underline"
                        >
                          {post.title}
                          {post.commentCount > 0 ? (
                            <span className="ml-1 text-[11.5px] font-extrabold text-blue-600">[{post.commentCount}]</span>
                          ) : null}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="flex flex-wrap items-center gap-1">
                          <span className="text-[12px] font-bold text-slate-700">{post.author.name}</span>
                          {post.author.crewName ? (
                            <span
                              className="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                              style={{
                                background: `${post.author.crewColor ?? "#2563eb"}1f`,
                                color: post.author.crewColor ?? "#2563eb",
                              }}
                            >
                              {post.author.crewName}
                            </span>
                          ) : null}
                        </span>
                      </td>
                      <td className="px-2 py-2.5 text-center text-[11.5px] tabular-nums text-slate-500">{post.view_count}</td>
                      <td className="px-2 py-2.5 text-center text-[11.5px] tabular-nums text-slate-500">{post.likeCount}</td>
                      <td className="px-3 py-2.5 text-center text-[11px] tabular-nums text-slate-400">{formatDateOnly(post.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 모바일 게시판 목록 */}
          <ul className="divide-y divide-sky-50 sm:hidden">
            {posts.map((post, index) => {
              const meta = loungeCategoryMeta(post.category);
              const number = total - (page - 1) * pageSize - index;
              return (
                <li key={post.id} data-testid={`lounge-mrow-${post.id}`} className="px-3.5 py-3">
                  <button
                    type="button"
                    className="block w-full text-left"
                    onClick={() => void openPost(post)}
                    aria-label={`${post.title} 상세 보기`}
                  >
                    <span className="flex items-center gap-1.5">
                      <span className={`inline-block rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${loungeBadgeClass(post.category)}`}>
                        {meta.icon} {meta.label}
                      </span>
                      <span className="text-[10.5px] tabular-nums text-slate-400">
                        {post.pinned ? "📌 고정" : `No. ${number > 0 ? number : "-"}`}
                      </span>
                    </span>
                    <span className="mt-1 block text-[13.5px] font-extrabold leading-snug text-slate-900">
                      {post.title}
                      {post.commentCount > 0 ? <span className="ml-1 text-[11.5px] text-blue-600">[{post.commentCount}]</span> : null}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                      <span className="font-bold text-slate-700">{post.author.name}</span>
                      {post.author.crewName ? <span>· {post.author.crewName}</span> : null}
                      <span>· 조회 {post.view_count}</span>
                      <span>· 추천 {post.likeCount}</span>
                      <span>· {formatDateOnly(post.created_at)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* 페이지네이션 */}
          {totalPages > 1 ? (
            <nav className="flex flex-wrap items-center justify-center gap-1.5 border-t border-sky-100 px-4 py-4" aria-label="게시판 페이지">
              {page > 1 ? (
                <Link
                  href={pageHref(category, q, page - 1)}
                  data-testid="page-prev"
                  className="rounded-lg border border-sky-100 bg-white px-2.5 py-1.5 text-[12px] font-bold text-slate-600 hover:border-sky-300 hover:text-blue-700"
                >
                  ‹ 이전
                </Link>
              ) : (
                <span className="rounded-lg border border-sky-50 bg-slate-50 px-2.5 py-1.5 text-[12px] font-bold text-slate-300">‹ 이전</span>
              )}
              {pageNumbers(page, totalPages).map((n, i) =>
                n === "..." ? (
                  <span key={`gap-${i}`} className="px-1 text-[12px] text-slate-400">
                    …
                  </span>
                ) : (
                  <Link
                    key={n}
                    href={pageHref(category, q, n)}
                    data-testid={`page-link-${n}`}
                    aria-current={n === page ? "page" : undefined}
                    className={`min-w-[32px] rounded-lg border px-2.5 py-1.5 text-center text-[12px] font-bold ${
                      n === page
                        ? "border-blue-500 bg-blue-600 text-white"
                        : "border-sky-100 bg-white text-slate-600 hover:border-sky-300 hover:text-blue-700"
                    }`}
                  >
                    {n}
                  </Link>
                ),
              )}
              {page < totalPages ? (
                <Link
                  href={pageHref(category, q, page + 1)}
                  data-testid="page-next"
                  className="rounded-lg border border-sky-100 bg-white px-2.5 py-1.5 text-[12px] font-bold text-slate-600 hover:border-sky-300 hover:text-blue-700"
                >
                  다음 ›
                </Link>
              ) : (
                <span className="rounded-lg border border-sky-50 bg-slate-50 px-2.5 py-1.5 text-[12px] font-bold text-slate-300">다음 ›</span>
              )}
            </nav>
          ) : null}
        </>
      )}

      {/* 글 상세 모달 — 본문 · 댓글 읽기/쓰기 · 응원 */}
      <CrewModal
        open={detailOpen}
        onOpenChange={(open) => {
          setDetailOpen(open);
          if (!open) {
            setDetail(null);
            setDetailError(null);
          }
        }}
        maxWidthClass="max-w-2xl"
        title={
          detail ? (
            <span className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${loungeBadgeClass(detail.post.category)}`}>
                {loungeCategoryMeta(detail.post.category).icon} {loungeCategoryMeta(detail.post.category).label}
              </span>
              <span>{detail.post.title}</span>
            </span>
          ) : (
            "광장 글"
          )
        }
        description={
          detail ? (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-bold text-slate-700">{detail.author.name}</span>
              {detail.author.crewName ? (
                <span
                  className="rounded-full px-1.5 py-0.5 text-[10.5px] font-bold"
                  style={{
                    background: `${detail.author.crewColor ?? "#2563eb"}1f`,
                    color: detail.author.crewColor ?? "#2563eb",
                  }}
                >
                  {detail.author.crewName}
                </span>
              ) : null}
              <span>{formatKstShort(detail.post.created_at)}</span>
              <span>· 조회 {detail.post.view_count}</span>
              <span>· 💬 {detail.comments.length}</span>
              <span>· ❤️ {detail.likeCount}</span>
            </span>
          ) : undefined
        }
      >
        <div data-testid="lounge-detail-modal" className="space-y-4">
          {detailLoading ? (
            <p className="py-8 text-center text-[13px] text-slate-500">글을 불러오는 중…</p>
          ) : detailError && !detail ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[12.5px] font-semibold text-red-600">{detailError}</p>
          ) : detail ? (
            <>
              <article className="whitespace-pre-wrap rounded-xl border border-sky-100 bg-sky-50/40 px-4 py-3.5 text-[13.5px] leading-[1.8] text-slate-800">
                {detail.post.content || "(본문 없음)"}
              </article>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {viewer.memberId ? (
                  <button
                    type="button"
                    data-testid="lounge-like-btn"
                    disabled={busy === "like"}
                    onClick={() => void toggleLike()}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-extrabold transition-colors ${
                      detail.likedByMe
                        ? "border-blue-400 bg-blue-50 text-blue-700"
                        : "border-sky-100 bg-white text-slate-600 hover:border-sky-300 hover:text-blue-700"
                    }`}
                  >
                    {detail.likedByMe ? "❤️" : "🤍"} 응원 {detail.likeCount}
                  </button>
                ) : (
                  <Link href={`/login?next=${encodeURIComponent(`/lounge?tab=feed`)}`} className="text-[12px] font-bold text-blue-600 hover:underline">
                    🤍 응원 {detail.likeCount} · 로그인하고 응원하기
                  </Link>
                )}
                <Link
                  href={`/lounge/${detail.post.id}`}
                  className="text-[11.5px] font-bold text-slate-500 hover:text-blue-700 hover:underline"
                >
                  전체 페이지로 보기 →
                </Link>
              </div>

              <div className="border-t border-sky-100 pt-3">
                <p className="text-[12.5px] font-extrabold text-slate-700">댓글 {detail.comments.length}</p>
                {detail.comments.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-dashed border-sky-100 bg-sky-50/40 py-4 text-center text-[12px] text-slate-500">
                    아직 댓글이 없어요. 첫 댓글을 남겨 보세요.
                  </p>
                ) : (
                  <ul className="mt-2 max-h-56 space-y-1.5 overflow-y-auto" data-testid="lounge-comment-list">
                    {detail.comments.map((c) => (
                      <li key={c.id} className="rounded-xl border border-sky-100 bg-white px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                          <span className="text-[12px] font-bold text-slate-800">{c.authorName}</span>
                          {c.authorCrewName ? (
                            <span
                              className="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                              style={{
                                background: `${c.authorCrewColor ?? "#2563eb"}1f`,
                                color: c.authorCrewColor ?? "#2563eb",
                              }}
                            >
                              {c.authorCrewName}
                            </span>
                          ) : null}
                          <span>{formatKstShort(c.createdAt)}</span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-slate-700">{c.content}</p>
                      </li>
                    ))}
                  </ul>
                )}

                {viewer.memberId ? (
                  <form onSubmit={submitComment} className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <textarea
                      data-testid="lounge-comment-input"
                      aria-label="댓글 작성"
                      rows={2}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="따뜻한 댓글을 남겨 주세요 (1~1000자)"
                      maxLength={1000}
                      className="field min-h-[46px] flex-1 resize-y text-[13px]"
                    />
                    <button
                      type="submit"
                      data-testid="lounge-comment-submit"
                      disabled={busy === "comment" || !commentText.trim()}
                      className="btn-primary shrink-0 !px-4 !py-2 !text-[12.5px]"
                    >
                      {busy === "comment" ? "등록 중…" : "댓글 등록"}
                    </button>
                  </form>
                ) : (
                  <Link
                    href={`/login?next=${encodeURIComponent(`/lounge?tab=feed`)}`}
                    className="mt-3 block rounded-xl border border-sky-100 bg-sky-50 px-3.5 py-2.5 text-center text-[12.5px] font-bold text-blue-700 hover:border-sky-300"
                  >
                    로그인하고 댓글 쓰기 →
                  </Link>
                )}
                {detailError ? (
                  <p className="mt-2 text-[12px] font-semibold text-red-600">{detailError}</p>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </CrewModal>
    </section>
  );
}
