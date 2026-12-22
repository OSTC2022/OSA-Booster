import { jsonError, jsonOk, requireSession } from "@/lib/api";
import { isApprovedMember } from "@/lib/auth";
import { getDb } from "@/lib/supabase";
import { isMeetupCategory } from "@/lib/room";
import type { CrewPostRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 정기런·번개 참석/취소 토글 — 해당 크루 크루원만, 정원(capacity) 체크 */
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
  const { data: postData } = await db
    .from("crew_posts")
    .select("id, crew_id, category, meetup_capacity")
    .eq("id", id)
    .maybeSingle();
  const post = postData as Pick<CrewPostRow, "id" | "crew_id" | "category" | "meetup_capacity"> | null;
  if (!post) return jsonError("글을 찾을 수 없습니다.", 404);
  if (!isMeetupCategory(post.category)) return jsonError("정기런·번개 모임 글에서만 참석할 수 있습니다.");
  if (post.crew_id !== member.crew_id) {
    return jsonError("이 크루의 크루원만 참석할 수 있습니다.", 403);
  }

  const { data: existing } = await db
    .from("crew_meetup_rsvps")
    .select("id")
    .eq("post_id", id)
    .eq("member_id", member.id)
    .maybeSingle();

  if (existing) {
    const { error } = await db
      .from("crew_meetup_rsvps")
      .delete()
      .eq("post_id", id)
      .eq("member_id", member.id);
    if (error) return jsonError(error.message, 500);
  } else {
    const { count: currentCount } = await db
      .from("crew_meetup_rsvps")
      .select("id", { count: "exact", head: true })
      .eq("post_id", id);
    if (post.meetup_capacity !== null && (currentCount ?? 0) >= post.meetup_capacity) {
      return jsonError(`정원(${post.meetup_capacity}명)이 가득 찼습니다.`, 409);
    }
    const { error } = await db
      .from("crew_meetup_rsvps")
      .insert({ post_id: id, member_id: member.id });
    if (error && error.code !== "23505") return jsonError(error.message, 500);
  }

  const { count } = await db
    .from("crew_meetup_rsvps")
    .select("id", { count: "exact", head: true })
    .eq("post_id", id);

  return jsonOk({ joined: !existing, rsvpCount: count ?? 0, memberName: member.name });
}
