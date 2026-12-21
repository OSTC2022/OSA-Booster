"use client";

import Link from "next/link";

import { MemberNameButton } from "@/components/member-profile-modal";
import { loungeBadgeClass, loungeCategoryMeta } from "@/lib/lounge";
import type { LoungePostSummary } from "@/lib/lounge-data";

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

/** 광장 소통 피드 — 카드형(펼침 미리보기) 피드 */
export function LoungeCardFeed({
  posts,
  pinnedPosts,
  canReorderPins,
  pinBusy,
  onMovePinned,
}: {
  posts: LoungePostSummary[];
  pinnedPosts: LoungePostSummary[];
  canReorderPins: boolean;
  pinBusy: string | null;
  onMovePinned: (post: LoungePostSummary, direction: "up" | "down") => void;
}) {
  return (
    <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5" data-testid="lounge-card-view">
      {posts.map((post) => {
        const meta = loungeCategoryMeta(post.category);
        const isNotice = post.category === "notice";
        const pinIndex = post.pinned ? pinnedPosts.findIndex((p) => p.id === post.id) : -1;
        return (
          <article
            key={post.id}
            data-testid={`lounge-card-${post.id}`}
            data-pinned={post.pinned ? "true" : "false"}
            className={`relative overflow-hidden rounded-2xl border p-4 ${
              post.pinned
                ? "border-red-100 bg-gradient-to-br from-red-50/70 via-amber-50/30 to-white"
                : "border-sky-100 bg-white"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <Link href={`/lounge/${post.id}`} className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {post.pinned && (
                    <span className="rounded-md bg-red-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                      [공지]
                    </span>
                  )}
                  <span
                    className={`inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${
                      isNotice ? "border-red-200 bg-red-50 text-red-600" : loungeBadgeClass(post.category)
                    }`}
                  >
                    {meta.icon} {meta.label}
                  </span>
                  {!post.pinned && post.number > 0 && (
                    <span className="text-[10.5px] tabular-nums text-slate-400">No. {post.number}</span>
                  )}
                </div>
                <h3 className="mt-2 text-[15px] font-extrabold leading-snug text-slate-900 hover:text-blue-700">
                  {post.title}
                  {post.commentCount > 0 ? (
                    <span className="ml-1 text-[12px] font-extrabold text-blue-600">[{post.commentCount}]</span>
                  ) : null}
                </h3>
                {post.content && (
                  <p className="mt-1.5 line-clamp-3 whitespace-pre-line text-[12px] leading-relaxed text-slate-500">
                    {post.content}
                  </p>
                )}
                {post.images.length > 0 && (
                  <div className="mt-2 flex gap-1.5">
                    {post.images.slice(0, 4).map((url, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={`${url}-${i}`}
                        src={url}
                        alt={`${post.title} 사진 ${i + 1}`}
                        className="h-14 w-14 rounded-lg border border-sky-100 object-cover"
                      />
                    ))}
                    <span className="inline-flex items-center gap-0.5 self-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10.5px] font-bold text-sky-700">
                      🖼️ {post.images.length}
                    </span>
                  </div>
                )}
              </Link>
              {canReorderPins && post.pinned ? (
                <div className="flex shrink-0 flex-col gap-1">
                  <button
                    type="button"
                    data-testid={`lounge-cpin-up-${post.id}`}
                    aria-label={`${post.title} 공지 순서 위로`}
                    disabled={pinIndex === 0 || pinBusy != null}
                    onClick={() => onMovePinned(post, "up")}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-amber-300 bg-white text-[10px] font-extrabold text-amber-700 disabled:opacity-30"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    data-testid={`lounge-cpin-down-${post.id}`}
                    aria-label={`${post.title} 공지 순서 아래로`}
                    disabled={pinIndex === pinnedPosts.length - 1 || pinBusy != null}
                    onClick={() => onMovePinned(post, "down")}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-amber-300 bg-white text-[10px] font-extrabold text-amber-700 disabled:opacity-30"
                  >
                    ▼
                  </button>
                </div>
              ) : null}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-sky-50 pt-2 text-[11px] text-slate-500">
              {post.author.id ? (
                <MemberNameButton
                  memberId={post.author.id}
                  name={post.author.name}
                  avatarUrl={post.author.avatarUrl ?? null}
                  className="font-bold text-slate-700"
                />
              ) : (
                <span className="font-bold text-slate-700">{post.author.name}</span>
              )}
              {post.author.crewName ? <span>· {post.author.crewName}</span> : null}
              <span>· 조회 {post.view_count}</span>
              <span>· 추천 {post.likeCount}</span>
              <span>· {formatDateOnly(post.created_at)}</span>
            </div>
          </article>
        );
      })}
    </div>
  );
}
