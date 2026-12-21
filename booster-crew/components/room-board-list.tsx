"use client";

import Link from "next/link";

import { useBoardViewMode } from "@/components/board-view-mode";
import { MemberNameButton } from "@/components/member-profile-modal";
import { PinOrderButtons } from "@/components/pin-order-buttons";
import { RoomPostAdminActions } from "@/components/room-post-admin-actions";
import {
  categoryBadgeClass,
  formatKstDateTime,
  formatKstShort,
  roomCategoryMeta,
  type RoomPostSummary,
} from "@/lib/room";

function PostExtras({ post }: { post: RoomPostSummary }) {
  return (
    <>
      {(post.images?.length ?? 0) > 0 ? (
        <span
          data-testid={`room-post-images-${post.id}`}
          className="ml-1 inline-flex items-center gap-0.5 rounded-full border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700"
        >
          🖼️ {post.images?.length}
        </span>
      ) : null}
      {post.commentCount > 0 ? (
        <span className="ml-1 text-[11px] font-extrabold text-blue-600">[{post.commentCount}]</span>
      ) : null}
    </>
  );
}

/**
 * 크루방 게시판 — 개인 선택 보기 모드
 * 기본: 네이버 카페형 목록형(📋) / 선택: 펼침 카드형(📰)
 */
export function RoomBoardList({
  posts,
  crewId,
  base,
  canManage,
  isMember,
}: {
  posts: RoomPostSummary[];
  crewId: string;
  base: string;
  canManage: boolean;
  isMember: boolean;
}) {
  const viewMode = useBoardViewMode();
  const pinnedPosts = posts.filter((p) => p.pinned);
  const regularPosts = posts.filter((p) => !p.pinned);
  const pinnedIds = pinnedPosts.map((p) => p.id);
  const canReorderPins = canManage && pinnedPosts.length >= 2;

  if (posts.length === 0) {
    return (
      <div className="panel p-10 text-center">
        <p className="text-[15px] font-bold text-slate-900">아직 이 게시판에 글이 없습니다.</p>
        <p className="mt-1 text-[13px] text-slate-500">
          {isMember ? "첫 글을 남겨 크루방을 채워 보세요." : "크루원이 되면 글을 쓰고 참석할 수 있습니다."}
        </p>
        {isMember && (
          <Link href={`${base}/new`} className="btn-primary mt-4">
            ✏️ 첫 글 쓰기
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="text-[11.5px] font-bold text-slate-500">
        고정 {pinnedPosts.length} · 전체 {posts.length}개
      </div>

      {viewMode === "list" ? (
        <section className="panel overflow-hidden" data-testid="room-list-view">
          {/* 데스크톱 — 네이버 카페형 목록 표 */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[640px] text-left text-[12.5px]">
              <thead className="bg-sky-50/70 text-[11px] text-slate-500">
                <tr className="border-b border-sky-100">
                  <th className="w-14 px-3 py-2 text-center font-bold">번호</th>
                  <th className="w-24 px-2 py-2 text-center font-bold">말머리</th>
                  <th className="px-3 py-2 font-bold">제목</th>
                  <th className="w-28 px-3 py-2 font-bold">작성자</th>
                  <th className="w-12 px-2 py-2 text-center font-bold">❤️</th>
                  <th className="w-20 px-3 py-2 text-center font-bold">작성일</th>
                  {canManage && <th className="w-44 px-2 py-2 text-center font-bold">관리</th>}
                </tr>
              </thead>
              <tbody>
                {pinnedPosts.map((post, pinIndex) => {
                  const meta = roomCategoryMeta(post.category);
                  return (
                    <tr
                      key={post.id}
                      data-testid={`room-post-${post.id}`}
                      data-pinned="true"
                      className="border-b border-sky-100 bg-gradient-to-r from-amber-50/70 via-sky-50/30 to-white"
                    >
                      <td className="px-2 py-2.5 text-center align-middle">
                        <div className="flex flex-col items-center gap-1">
                          <span className="inline-flex items-center rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                            📌 고정
                          </span>
                          {canReorderPins ? (
                            <PinOrderButtons
                              crewId={crewId}
                              postId={post.id}
                              canUp={pinIndex > 0}
                              canDown={pinIndex < pinnedPosts.length - 1}
                            />
                          ) : null}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-center align-middle">
                        <span className={`inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${categoryBadgeClass(post.category)}`}>
                          {meta.icon} {meta.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 align-middle">
                        <Link
                          href={`${base}/${post.id}`}
                          className="flex flex-wrap items-center gap-1 text-[13.5px] font-extrabold text-slate-900 hover:text-blue-700 hover:underline"
                        >
                          {post.title}
                          <PostExtras post={post} />
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 align-middle">
                        {post.author_id ? (
                          <MemberNameButton
                            memberId={post.author_id}
                            name={post.authorName}
                            avatarUrl={post.authorAvatarUrl ?? null}
                            className="text-[12px] font-bold text-slate-700"
                          />
                        ) : (
                          <span className="text-[12px] font-bold text-slate-700">{post.authorName}</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-center align-middle text-[11.5px] tabular-nums text-slate-500">
                        {post.likeCount}
                      </td>
                      <td className="px-3 py-2.5 text-center align-middle text-[11px] tabular-nums text-slate-400">
                        {formatKstShort(post.created_at)}
                      </td>
                      {canManage && (
                        <td className="px-2 py-2.5 text-center align-middle">
                          <RoomPostAdminActions postId={post.id} pinned={post.pinned} category={post.category} testIdPrefix="room-manage-d" />
                        </td>
                      )}
                    </tr>
                  );
                })}
                {regularPosts.map((post, idx) => {
                  const meta = roomCategoryMeta(post.category);
                  const number = regularPosts.length - idx;
                  return (
                    <tr
                      key={post.id}
                      data-testid={`room-post-${post.id}`}
                      data-pinned="false"
                      className="border-b border-sky-50 transition-colors hover:bg-sky-50/40"
                    >
                      <td className="px-3 py-2.5 text-center text-[11.5px] tabular-nums text-slate-400">
                        {number}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <span className={`inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${categoryBadgeClass(post.category)}`}>
                          {meta.icon} {meta.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <Link
                          href={`${base}/${post.id}`}
                          className="flex flex-wrap items-center gap-1 text-[13px] font-bold text-slate-900 hover:text-blue-700 hover:underline"
                        >
                          {post.title}
                          <PostExtras post={post} />
                        </Link>
                      </td>
                      <td className="px-3 py-2.5">
                        {post.author_id ? (
                          <MemberNameButton
                            memberId={post.author_id}
                            name={post.authorName}
                            avatarUrl={post.authorAvatarUrl ?? null}
                            className="text-[12px] font-bold text-slate-700"
                          />
                        ) : (
                          <span className="text-[12px] font-bold text-slate-700">{post.authorName}</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-center text-[11.5px] tabular-nums text-slate-500">
                        {post.likeCount}
                      </td>
                      <td className="px-3 py-2.5 text-center text-[11px] tabular-nums text-slate-400">
                        {formatKstShort(post.created_at)}
                      </td>
                      {canManage && (
                        <td className="px-2 py-2.5 text-center align-middle">
                          <RoomPostAdminActions postId={post.id} pinned={post.pinned} category={post.category} testIdPrefix="room-manage-d" />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 모바일 목록 */}
          <ul className="divide-y divide-sky-50 sm:hidden">
            {pinnedPosts.map((post, pinIndex) => {
              const meta = roomCategoryMeta(post.category);
              return (
                <li
                  key={post.id}
                  data-testid={`room-post-${post.id}`}
                  data-pinned="true"
                  className="bg-gradient-to-r from-amber-50/70 via-sky-50/30 to-white px-3.5 py-3"
                >
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                      📌
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`${base}/${post.id}`}
                        className="block text-[13.5px] font-extrabold leading-snug text-slate-900"
                      >
                        {post.title}
                        <PostExtras post={post} />
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span className={`inline-block rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${categoryBadgeClass(post.category)}`}>
                          {meta.icon} {meta.label}
                        </span>
                        {post.author_id ? (
                          <MemberNameButton
                            memberId={post.author_id}
                            name={post.authorName}
                            avatarUrl={post.authorAvatarUrl ?? null}
                            className="text-[11px] font-bold text-slate-700"
                          />
                        ) : (
                          <span className="font-bold text-slate-700">{post.authorName}</span>
                        )}
                        <span>· ❤️ {post.likeCount}</span>
                        <span>· {formatKstShort(post.created_at)}</span>
                      </div>
                    </div>
                    {canReorderPins ? (
                      <PinOrderButtons
                        crewId={crewId}
                        postId={post.id}
                        canUp={pinIndex > 0}
                        canDown={pinIndex < pinnedPosts.length - 1}
                      />
                    ) : null}
                  </div>
                  {canManage ? (
                    <div className="mt-2 flex justify-end">
                      <RoomPostAdminActions postId={post.id} pinned={post.pinned} category={post.category} testIdPrefix="room-manage-m" />
                    </div>
                  ) : null}
                </li>
              );
            })}
            {regularPosts.map((post, idx) => {
              const meta = roomCategoryMeta(post.category);
              const number = regularPosts.length - idx;
              return (
                <li key={post.id} data-testid={`room-post-${post.id}`} data-pinned="false" className="px-3.5 py-3">
                  <Link href={`${base}/${post.id}`} className="block w-full text-left">
                    <div className="flex items-center gap-1.5">
                      <span className={`inline-block rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${categoryBadgeClass(post.category)}`}>
                        {meta.icon} {meta.label}
                      </span>
                      <span className="text-[10.5px] tabular-nums text-slate-400">No. {number}</span>
                    </div>
                    <div className="mt-1 text-[13.5px] font-extrabold leading-snug text-slate-900">
                      {post.title}
                      <PostExtras post={post} />
                    </div>
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                    {post.author_id ? (
                      <MemberNameButton
                        memberId={post.author_id}
                        name={post.authorName}
                        avatarUrl={post.authorAvatarUrl ?? null}
                        className="text-[11px] font-bold text-slate-700"
                      />
                    ) : (
                      <span className="font-bold text-slate-700">{post.authorName}</span>
                    )}
                    <span>· ❤️ {post.likeCount}</span>
                    <span>· {formatKstShort(post.created_at)}</span>
                  </div>
                  {canManage ? (
                    <div className="mt-2 flex justify-end">
                      <RoomPostAdminActions postId={post.id} pinned={post.pinned} category={post.category} testIdPrefix="room-manage-m" />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <section className="space-y-2.5" data-testid="room-card-view">
          {posts.map((post) => {
            const meta = roomCategoryMeta(post.category);
            const isMeetup = post.category === "meetup";
            const pinIndex = post.pinned ? pinnedIds.indexOf(post.id) : -1;
            const canReorder = canManage && post.pinned && pinnedPosts.length >= 2;
            return (
              <article
                key={post.id}
                data-testid={`room-post-${post.id}`}
                className="panel p-4 transition-colors hover:border-sky-200 sm:p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <Link href={`${base}/${post.id}`} className="block">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        {post.pinned && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">📌 고정</span>
                        )}
                        <span className={`rounded-full border px-2 py-0.5 ${categoryBadgeClass(post.category)}`}>
                          {meta.icon} {meta.label}
                        </span>
                        {post.category === "notice" && (
                          <span className="rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                            필독
                          </span>
                        )}
                        {(post.images?.length ?? 0) > 0 ? (
                          <span
                            data-testid={`room-post-images-${post.id}`}
                            className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-sky-700"
                          >
                            🖼️ 사진 {post.images?.length}
                          </span>
                        ) : null}
                        {isMeetup && post.meetup_at && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                            📅 {formatKstDateTime(post.meetup_at)}
                          </span>
                        )}
                      </div>
                      <h2 className="mt-2 text-[16px] font-extrabold text-slate-900 sm:text-[17px]">
                        {post.title}
                      </h2>
                      {post.content && (
                        <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-slate-500">{post.content}</p>
                      )}
                      {isMeetup && (
                        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-700">
                          {post.meetup_place && <span>📍 {post.meetup_place}</span>}
                          {post.meetup_pace && <span>⚡ {post.meetup_pace}</span>}
                          <span>
                            👥 참석 {post.rsvpCount}
                            {post.meetup_capacity ? `/${post.meetup_capacity}` : ""}명
                          </span>
                        </div>
                      )}
                    </Link>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      {post.author_id ? (
                        <MemberNameButton
                          memberId={post.author_id}
                          name={post.authorName}
                          avatarUrl={post.authorAvatarUrl ?? null}
                          className="font-semibold text-slate-700"
                        />
                      ) : (
                        <span className="font-semibold text-slate-700">{post.authorName}</span>
                      )}
                      <span>{formatKstShort(post.created_at)}</span>
                      <span>💬 {post.commentCount}</span>
                      <span>❤️ {post.likeCount}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {canManage && (
                      <RoomPostAdminActions postId={post.id} pinned={post.pinned} category={post.category} testIdPrefix="room-manage-c" />
                    )}
                    {canReorder ? (
                      <PinOrderButtons
                        crewId={crewId}
                        postId={post.id}
                        canUp={pinIndex > 0}
                        canDown={pinIndex < pinnedPosts.length - 1}
                      />
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
