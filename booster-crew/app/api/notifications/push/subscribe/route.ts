import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type SubscribeBody = {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown };
  userAgent?: unknown;
};

/** 현재 세션 회원의 웹 푸시 구독 저장/갱신 — 같은 endpoint 는 최신 회원·키로 덮어쓴다 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;

  const body = (await readJsonBody(request)) as SubscribeBody;
  const endpoint = str(body.endpoint);
  const p256dh = str(body.keys?.p256dh);
  const authSecret = str(body.keys?.auth);
  if (!/^https:\/\//i.test(endpoint) || endpoint.length > 2048) {
    return jsonError("구독 주소가 올바르지 않습니다.");
  }
  if (!p256dh || !authSecret || p256dh.length > 512 || authSecret.length > 512) {
    return jsonError("구독 키가 올바르지 않습니다.");
  }
  const userAgent = str(body.userAgent).slice(0, 300) || request.headers.get("user-agent")?.slice(0, 300) || null;

  const db = getDb();
  const now = new Date().toISOString();
  const { error } = await db.from("push_subscriptions").upsert(
    {
      member_id: auth.session.member.id,
      endpoint,
      p256dh,
      auth: authSecret,
      user_agent: userAgent,
      updated_at: now,
    },
    { onConflict: "endpoint" },
  );
  if (error) {
    console.warn("[push/subscribe] upsert", error.message);
    return jsonError("알림 구독을 저장하지 못했습니다.", 500);
  }
  return jsonOk({ subscribed: true });
}

/** 현재 세션 회원의 웹 푸시 구독 해제 — { endpoint } */
export async function DELETE(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;

  const body = await readJsonBody(request);
  const endpoint = str(body.endpoint) || new URL(request.url).searchParams.get("endpoint")?.trim() || "";
  if (!endpoint) return jsonError("해제할 구독 주소가 필요합니다.");

  const db = getDb();
  const { error } = await db
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint)
    .eq("member_id", auth.session.member.id);
  if (error) {
    console.warn("[push/subscribe] delete", error.message);
    return jsonError("알림 구독을 해제하지 못했습니다.", 500);
  }
  return jsonOk({ subscribed: false });
}
