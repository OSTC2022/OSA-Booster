import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isApprovedMember, isCrewAdmin } from "@/lib/auth";
import { movePinnedPost } from "@/lib/pin-order";

export const dynamic = "force-dynamic";

/** 크루방 상단 고정 글 순서 변경 (▲/▼) — 크루장·운영진 전용 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;
  if (!isApprovedMember(member)) return jsonError("가입 승인 후 크루방을 이용할 수 있습니다.", 403);
  if (!isCrewAdmin(member)) return jsonError("크루장·운영진만 고정 순서를 바꿀 수 있습니다.", 403);

  const body = await readJsonBody(request);
  const crewId = str(body.crewId);
  const postId = str(body.postId);
  const direction = str(body.direction);
  if (!crewId || crewId !== member.crew_id) {
    return jsonError("이 크루의 운영진만 고정 순서를 바꿀 수 있습니다.", 403);
  }
  if (!postId) return jsonError("글을 선택해 주세요.");
  if (direction !== "up" && direction !== "down") return jsonError("이동 방향을 확인해 주세요.");

  const result = await movePinnedPost({ table: "crew_posts", crewId, postId, direction });
  if (!result.ok) return jsonError(result.error);
  return jsonOk({ order: result.order });
}
