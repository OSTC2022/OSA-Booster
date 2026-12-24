import webpush from "web-push";

import { isExpiredPushStatus } from "@/lib/notification-shared";
import { getDb } from "@/lib/supabase";

/**
 * 크루원 웹 푸시(Web Push · PWA) — 0원 오픈소스 web-push + VAPID
 *  · VAPID 환경변수: NEXT_PUBLIC_VAPID_PUBLIC_KEY · VAPID_PRIVATE_KEY · VAPID_SUBJECT
 *  · 키가 없으면 안전 no-op (알림 INSERT 등 본 요청은 그대로 진행)
 *  · 404 / 410 만료 구독은 push_subscriptions 에서 자동 삭제
 *  · 모든 실패는 삼켜서 호출한 요청을 절대 실패시키지 않는다 (non-blocking)
 */

export const DEFAULT_VAPID_SUBJECT = "mailto:contact@crewone.co.kr";

export function getVapidPublicKey(): string {
  return (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? process.env.VAPID_PUBLIC_KEY ?? "").trim();
}

function getVapidPrivateKey(): string {
  return (process.env.VAPID_PRIVATE_KEY ?? "").trim();
}

export function getVapidSubject(): string {
  return (process.env.VAPID_SUBJECT ?? "").trim() || DEFAULT_VAPID_SUBJECT;
}

/** 서버에 웹 푸시 키가 설정돼 있는가 */
export function isWebPushConfigured(): boolean {
  return Boolean(getVapidPublicKey() && getVapidPrivateKey());
}

export type PushPayload = {
  title: string;
  body?: string | null;
  /** 알림 클릭 시 이동할 사이트 내부 경로 (예: /crews/{id}/room) */
  url?: string | null;
  /** 같은 tag 알림은 기기에 하나만 남는다 */
  tag?: string | null;
  category?: string | null;
};

export type PushSendResult = {
  configured: boolean;
  attempted: number;
  sent: number;
  removed: number;
  failed: number;
};

type PushSubRow = {
  id: string;
  member_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

const SEND_CONCURRENCY = 5;
const SEND_TIMEOUT_MS = 4000;
const TOTAL_TIME_BUDGET_MS = 8000;

/**
 * 회원 여러 명에게 같은 웹 푸시를 보낸다 (그 회원들의 모든 구독 기기로).
 *  · 키 미설정 → { configured: false } 안전 no-op
 *  · 404/410 → 만료 구독 자동 삭제
 *  · 타임아웃·네트워크 오류 → 실패 카운트만 올리고 계속
 */
export async function sendWebPushToMembers(
  memberIds: string[],
  payload: PushPayload,
): Promise<PushSendResult> {
  const result: PushSendResult = { configured: false, attempted: 0, sent: 0, removed: 0, failed: 0 };
  try {
    if (!isWebPushConfigured()) return result;
    result.configured = true;

    const ids = Array.from(new Set((memberIds ?? []).filter((v): v is string => Boolean(v))));
    if (ids.length === 0) return result;

    const db = getDb();
    const { data, error } = await db
      .from("push_subscriptions")
      .select("id, member_id, endpoint, p256dh, auth")
      .in("member_id", ids);
    if (error) {
      console.warn("[push] subscriptions lookup", error.message);
      return result;
    }
    const subs = (data as PushSubRow[] | null) ?? [];
    if (subs.length === 0) return result;

    webpush.setVapidDetails(getVapidSubject(), getVapidPublicKey(), getVapidPrivateKey());

    const body = JSON.stringify({
      title: payload.title,
      body: payload.body ?? "",
      url: payload.url ?? "/",
      tag: payload.tag ?? payload.category ?? "crewone",
      category: payload.category ?? null,
      icon: "/icon-192.png?v=9",
      badge: "/icon-192.png?v=9",
    });

    const startedAt = Date.now();
    const expiredIds: string[] = [];

    async function sendOne(sub: PushSubRow): Promise<void> {
      if (Date.now() - startedAt > TOTAL_TIME_BUDGET_MS) {
        result.failed += 1;
        return;
      }
      result.attempted += 1;
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          body,
          { TTL: 86_400, urgency: "normal", timeout: SEND_TIMEOUT_MS },
        );
        result.sent += 1;
      } catch (err) {
        const statusCode = (err as { statusCode?: number } | null)?.statusCode;
        if (isExpiredPushStatus(statusCode)) {
          expiredIds.push(sub.id);
        } else {
          result.failed += 1;
          console.warn("[push] send failed", statusCode ?? (err instanceof Error ? err.message : "error"));
        }
      }
    }

    for (let i = 0; i < subs.length; i += SEND_CONCURRENCY) {
      await Promise.all(subs.slice(i, i + SEND_CONCURRENCY).map((sub) => sendOne(sub)));
    }

    if (expiredIds.length > 0) {
      const { error: deleteError } = await db.from("push_subscriptions").delete().in("id", expiredIds);
      if (deleteError) {
        console.warn("[push] expired cleanup", deleteError.message);
      } else {
        result.removed = expiredIds.length;
      }
    }
    return result;
  } catch (error) {
    console.warn("[push] sendWebPushToMembers", error instanceof Error ? error.message : error);
    return result;
  }
}
