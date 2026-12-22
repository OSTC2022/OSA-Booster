import { jsonError, jsonOk, readJsonBody, requireSession } from "@/lib/api";
import { toggleMemberBlock } from "@/lib/blocks";

export const dynamic = "force-dynamic";

/**
 * 조용한 회원 차단 토글 (뮤트)
 *  · body.blocked === true → 차단, false → 해제, 없으면 토글
 *  · 차단당한 회원에게는 어떤 알림·표시도 보내지 않는다.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = (await readJsonBody(request).catch(() => ({}))) as Record<string, unknown>;
  const force = typeof body.blocked === "boolean" ? body.blocked : undefined;
  const result = await toggleMemberBlock(auth.session.member.id, id, force);
  if (!result.ok) return jsonError(result.error, result.status ?? 500);
  return jsonOk({ blocked: result.blocked });
}
