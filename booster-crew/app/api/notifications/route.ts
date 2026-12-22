import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { listNotifications, markNotificationsRead } from "@/lib/social";

export const dynamic = "force-dynamic";

/** 인앱 알림 목록 + 미읽음 개수 (최신순 최대 20개) */
export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { items, unreadCount } = await listNotifications(auth.session.member.id);
  return jsonOk({ items, unreadCount });
}

/** 알림 읽음 처리 — { id } 또는 { all: true } */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const id = str(body.id);
  const all = body.all === true;
  if (!id && !all) return jsonError("읽음 처리할 알림을 선택해 주세요.");
  const { unreadCount } = await markNotificationsRead(auth.session.member.id, { id: id || undefined, all });
  return jsonOk({ unreadCount });
}
