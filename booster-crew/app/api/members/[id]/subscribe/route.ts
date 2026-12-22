import { jsonError, jsonOk, requireSession } from "@/lib/api";
import { toggleAuthorSubscription } from "@/lib/social";

export const dynamic = "force-dynamic";

/** 🔔 작성자 글 알림 구독 토글 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const result = await toggleAuthorSubscription(auth.session.member.id, id);
  if (!result.ok) return jsonError(result.error, result.status ?? 500);
  return jsonOk({ subscribed: result.subscribed, subscriberCount: result.subscriberCount });
}
