import { jsonError, jsonOk, requireSession } from "@/lib/api";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 광장 좋아요/응원 토글 — 로그인한 크루원이면 누구나 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  const db = getDb();
  const { data: post } = await db.from("crew_lounge_posts").select("id").eq("id", id).maybeSingle();
  if (!post) return jsonError("글을 찾을 수 없습니다.", 404);

  const { data: existing } = await db
    .from("crew_lounge_likes")
    .select("id")
    .eq("post_id", id)
    .eq("member_id", member.id)
    .maybeSingle();

  if (existing) {
    const { error } = await db
      .from("crew_lounge_likes")
      .delete()
      .eq("post_id", id)
      .eq("member_id", member.id);
    if (error) return jsonError(error.message, 500);
  } else {
    const { error } = await db.from("crew_lounge_likes").insert({ post_id: id, member_id: member.id });
    if (error && error.code !== "23505") return jsonError(error.message, 500);
  }

  const { count } = await db
    .from("crew_lounge_likes")
    .select("id", { count: "exact", head: true })
    .eq("post_id", id);
  return jsonOk({ liked: !existing, likeCount: count ?? 0 });
}
