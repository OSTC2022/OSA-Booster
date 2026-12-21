import type { NextRequest } from "next/server";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { getSession, isPlatformAdmin } from "@/lib/auth";
import { isLoungeCategory, type LoungeCategory } from "@/lib/lounge";
import { getLoungePostDetail } from "@/lib/lounge-data";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type LoungePostRow = {
  id: string;
  author_id: string | null;
  category: LoungeCategory;
  title: string;
  content: string;
  pinned: boolean;
};

/** 광장 글 상세 (모달용) — 본문·댓글·좋아요·조회수(+1) */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const detail = await getLoungePostDetail(id);
  if (!detail) return jsonError("글을 찾을 수 없습니다.", 404);

  const db = getDb();
  const nextViewCount = detail.post.view_count + 1;
  await db.from("crew_lounge_posts").update({ view_count: nextViewCount }).eq("id", id);

  const session = await getSession();
  return jsonOk({
    post: { ...detail.post, view_count: nextViewCount },
    author: detail.author,
    comments: detail.comments,
    likeCount: detail.likeCount,
    likedByMe: Boolean(session && detail.likedMemberIds.includes(session.member.id)),
    viewer: {
      memberId: session?.member.id ?? null,
      isPlatformAdmin: Boolean(session && isPlatformAdmin(session.member)),
    },
  });
}

/** 광장 글 수정 — 작성자 본인 또는 플랫폼 관리자. 고정은 플랫폼 관리자만 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;
  const admin = isPlatformAdmin(member);

  const db = getDb();
  const { data: postData } = await db.from("crew_lounge_posts").select("*").eq("id", id).maybeSingle();
  const post = postData as LoungePostRow | null;
  if (!post) return jsonError("글을 찾을 수 없습니다.", 404);
  if (post.author_id !== member.id && !admin) {
    return jsonError("작성자 또는 플랫폼 관리자만 수정할 수 있습니다.", 403);
  }

  const body = await readJsonBody(request);
  if (Object.keys(body).length === 1 && typeof body.pinned === "boolean") {
    if (!admin) return jsonError("상단 고정은 플랫폼 관리자만 할 수 있습니다.", 403);
    const { error } = await db
      .from("crew_lounge_posts")
      .update({ pinned: body.pinned, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) return jsonError(error.message, 500);
    return jsonOk({ pinned: body.pinned });
  }

  const category = str(body.category ?? post.category);
  if (!isLoungeCategory(category)) return jsonError("게시판을 선택해 주세요.");
  const title = str(body.title ?? post.title);
  const content = str(body.content ?? post.content);
  if (title.length < 2 || title.length > 120) return jsonError("제목을 2~120자로 입력해 주세요.");
  if (content.length > 5000) return jsonError("내용은 5000자 이하로 입력해 주세요.");
  const pinned = admin ? (typeof body.pinned === "boolean" ? body.pinned : post.pinned) : post.pinned;

  const { data, error } = await db
    .from("crew_lounge_posts")
    .update({ category, title, content, pinned, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error || !data) return jsonError(error?.message ?? "수정하지 못했습니다.", 500);
  return jsonOk({ post: data });
}

/** 광장 글 삭제 — 작성자 본인 또는 플랫폼 관리자 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  const db = getDb();
  const { data: postData } = await db.from("crew_lounge_posts").select("*").eq("id", id).maybeSingle();
  const post = postData as LoungePostRow | null;
  if (!post) return jsonError("글을 찾을 수 없습니다.", 404);
  if (post.author_id !== member.id && !isPlatformAdmin(member)) {
    return jsonError("작성자 또는 플랫폼 관리자만 삭제할 수 있습니다.", 403);
  }
  const { error } = await db.from("crew_lounge_posts").delete().eq("id", id);
  if (error) return jsonError(error.message, 500);
  return jsonOk();
}
