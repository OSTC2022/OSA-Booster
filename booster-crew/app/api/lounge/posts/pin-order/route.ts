import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { movePinnedPost } from "@/lib/pin-order";

export const dynamic = "force-dynamic";

/** 광장 공지·상단 고정 글 순서 변경 (▲/▼) — 플랫폼 총관리자 전용 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;
  if (!isPlatformAdmin(member)) {
    return jsonError("상단 고정 순서는 플랫폼 총관리자만 바꿀 수 있습니다.", 403);
  }
  const body = await readJsonBody(request);
  const postId = str(body.postId);
  const direction = str(body.direction);
  if (!postId) return jsonError("글을 선택해 주세요.");
  if (direction !== "up" && direction !== "down") return jsonError("이동 방향을 확인해 주세요.");

  const result = await movePinnedPost({ table: "crew_lounge_posts", postId, direction });
  if (!result.ok) return jsonError(result.error);
  return jsonOk({ order: result.order });
}
