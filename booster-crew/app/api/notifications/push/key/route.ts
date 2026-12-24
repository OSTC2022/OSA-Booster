import { jsonOk } from "@/lib/api";
import { getVapidPublicKey, isWebPushConfigured } from "@/lib/push";

export const dynamic = "force-dynamic";

/** 웹 푸시 공개키(VAPID public key) — 브라우저 PushManager.subscribe 에 넘기는 공개 값 */
export async function GET() {
  return jsonOk({
    configured: isWebPushConfigured(),
    publicKey: getVapidPublicKey() || null,
  });
}
