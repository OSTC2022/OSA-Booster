import { jsonError, jsonOk, requireSession } from "@/lib/api";
import { toggleProfileLike } from "@/lib/social";

export const dynamic = "force-dynamic";

/** 프로필 카드 ❤️ 좋아요 토글 — 로그인한 크루원이면 누구나 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const result = await toggleProfileLike(auth.session.member.id, id);
  if (!result.ok) return jsonError(result.error, result.status ?? 500);
  return jsonOk({ liked: result.liked, likeCount: result.likeCount });
}
