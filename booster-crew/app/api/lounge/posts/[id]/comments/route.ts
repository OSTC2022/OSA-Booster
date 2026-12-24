import type { NextRequest } from "next/server";
import { after } from "next/server";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { checkCommentRateLimit } from "@/lib/anti-spam";
import { isPlatformAdmin } from "@/lib/auth";
import { notifyMembers } from "@/lib/social";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 광장 댓글 작성 — 로그인한 크루원이면 누구나(다른 크루끼리도 교류) */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member, crew } = auth.session;

  const db = getDb();
  const { data: post } = await db.from("crew_lounge_posts").select("id, author_id, title").eq("id", id).maybeSingle();
  if (!post) return jsonError("글을 찾을 수 없습니다.", 404);
  const postRow = post as { id: string; author_id: string | null; title?: string | null };

  const body = await readJsonBody(request);
  const content = str(body.content);
  if (content.length < 1 || content.length > 1000) {
    return jsonError("댓글을 1~1000자로 입력해 주세요.");
  }

  // 도배 방지·댓글 작성 제한 (실제 DB 작성 이력 기준)
  const guard = await checkCommentRateLimit(member, { content });
  if (!guard.ok) return jsonError(guard.error, guard.status);

  const { data, error } = await db
    .from("crew_lounge_comments")
    .insert({ post_id: id, author_id: member.id, content })
    .select("*")
    .single();
  if (error || !data) return jsonError(error?.message ?? "댓글을 저장하지 못했습니다.", 500);
  const row = data as { id: string; author_id: string | null; content: string; created_at: string };
  // 글 작성자에게 댓글 알림 (social 카테고리 · 인앱+웹 푸시 · 본인 댓글 제외)
  if (postRow.author_id && postRow.author_id !== member.id) {
    after(async () => {
      await notifyMembers({
        memberIds: [postRow.author_id as string],
        category: "social",
        type: "post_comment",
        title: `${member.name} 님이 광장 글에 댓글을 남겼어요`,
        body: content,
        linkUrl: `/lounge/${id}`,
        actorMemberId: member.id,
        pushTag: `lounge_comment:${id}`,
      });
    });
  }
  return jsonOk({
    comment: {
      id: row.id,
      authorId: row.author_id,
      authorName: member.name,
      authorCrewName: crew?.name ?? null,
      authorCrewColor: crew?.color ?? null,
      content: row.content,
      createdAt: row.created_at,
    },
  });
}

/** 광장 댓글 삭제 — 댓글 작성자, 글 작성자, 플랫폼 관리자 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  const commentId = (request.nextUrl.searchParams.get("commentId") ?? "").trim();
  if (!commentId) return jsonError("삭제할 댓글을 찾을 수 없습니다.");

  const db = getDb();
  const [{ data: comment }, { data: post }] = await Promise.all([
    db.from("crew_lounge_comments").select("id, author_id").eq("id", commentId).eq("post_id", id).maybeSingle(),
    db.from("crew_lounge_posts").select("author_id").eq("id", id).maybeSingle(),
  ]);
  if (!comment || !post) return jsonError("댓글을 찾을 수 없습니다.", 404);
  const commentRow = comment as { id: string; author_id: string | null };
  const postRow = post as { author_id: string | null };
  const allowed =
    commentRow.author_id === member.id || postRow.author_id === member.id || isPlatformAdmin(member);
  if (!allowed) return jsonError("본인 댓글 또는 글 작성자·관리자만 삭제할 수 있습니다.", 403);

  const { error } = await db.from("crew_lounge_comments").delete().eq("id", commentId);
  if (error) return jsonError(error.message, 500);
  return jsonOk();
}
