import { jsonError, jsonOk, requireSession } from "@/lib/api";
import { isApprovedMember } from "@/lib/auth";
import { getDb } from "@/lib/supabase";
import type { CrewPostRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 좋아요/응원 토글 — 해당 크루 크루원만 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;
  if (!isApprovedMember(member)) return jsonError("가입 승인 후 크루방을 이용할 수 있습니다.", 403);

  const db = getDb();
  const { data: postData } = await db.from("crew_posts").select("id, crew_id").eq("id", id).maybeSingle();
  const post = postData as Pick<CrewPostRow, "id" | "crew_id"> | null;
  if (!post) return jsonError("글을 찾을 수 없습니다.", 404);
  if (post.crew_id !== member.crew_id) {
    return jsonError("이 크루의 크루원만 응원할 수 있습니다.", 403);
  }

  const { data: existing } = await db
    .from("crew_post_likes")
    .select("id")
    .eq("post_id", id)
    .eq("member_id", member.id)
    .maybeSingle();

  if (existing) {
    const { error } = await db
      .from("crew_post_likes")
      .delete()
      .eq("post_id", id)
      .eq("member_id", member.id);
    if (error) return jsonError(error.message, 500);
  } else {
    const { error } = await db
      .from("crew_post_likes")
      .insert({ post_id: id, member_id: member.id });
    if (error && error.code !== "23505") return jsonError(error.message, 500);
  }

  const { count } = await db
    .from("crew_post_likes")
    .select("id", { count: "exact", head: true })
    .eq("post_id", id);

  return jsonOk({ liked: !existing, likeCount: count ?? 0 });
}
