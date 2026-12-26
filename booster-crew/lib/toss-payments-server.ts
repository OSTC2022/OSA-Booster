/**
 * 토스페이먼츠 v2 서버 승인 어댑터 (서버 전용)
 *  · TOSS_SECRET_KEY 는 서버 환경변수에만 존재한다 (클라이언트 번들에 노출 금지).
 *  · 승인 API: POST https://api.tosspayments.com/v1/payments/confirm  (Basic 인증: secretKey + ":")
 */

export const TOSS_CONFIRM_URL = "https://api.tosspayments.com/v1/payments/confirm";

export function getTossPaymentsConfig(): { enabled: boolean; clientKey: string; secretKey: string } {
  const clientKey = (process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY ?? "").trim();
  const secretKey = (process.env.TOSS_SECRET_KEY ?? "").trim();
  return { enabled: Boolean(clientKey && secretKey), clientKey, secretKey };
}

export function tossBasicAuthHeader(secretKey: string): string {
  return `Basic ${Buffer.from(`${secretKey}:`, "utf8").toString("base64")}`;
}

export type TossConfirmResult =
  | { ok: true; payment: Record<string, unknown> }
  | { ok: false; status: number; error: string; code?: string };

/** 결제 승인 — 금액·주문번호·결제키를 토스에 보내 승인받는다 */
export async function confirmTossPayment(params: {
  paymentKey: string;
  orderId: string;
  amount: number;
}): Promise<TossConfirmResult> {
  const { enabled, secretKey } = getTossPaymentsConfig();
  if (!enabled) {
    return {
      ok: false,
      status: 503,
      error: "PG 연동 준비 중이에요 — 토스페이먼츠 키가 등록되면 즉시 개통됩니다.",
    };
  }
  try {
    const res = await fetch(TOSS_CONFIRM_URL, {
      method: "POST",
      headers: {
        Authorization: tossBasicAuthHeader(secretKey),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        paymentKey: params.paymentKey,
        orderId: params.orderId,
        amount: params.amount,
      }),
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const message = typeof json.message === "string" ? json.message : "결제 승인에 실패했습니다.";
      const code = typeof json.code === "string" ? json.code : undefined;
      return { ok: false, status: res.status === 400 ? 400 : 502, error: message, code };
    }
    return { ok: true, payment: json };
  } catch (error) {
    console.error("[toss-payments] confirm", error instanceof Error ? error.message : error);
    return { ok: false, status: 502, error: "결제 승인 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}

/** 토스 승인 응답에서 주문 메타에 보관할 요약만 추린다 */
export function summarizeTossPayment(payment: Record<string, unknown>): Record<string, unknown> {
  const card = (payment.card ?? null) as Record<string, unknown> | null;
  return {
    method: payment.method ?? null,
    status: payment.status ?? null,
    approvedAt: payment.approvedAt ?? null,
    totalAmount: payment.totalAmount ?? null,
    receiptUrl: (payment.receipt as { url?: string } | undefined)?.url ?? null,
    card: card
      ? {
          company: card.company ?? null,
          number: card.number ?? null,
          cardType: card.cardType ?? null,
          ownerType: card.ownerType ?? null,
        }
      : null,
  };
}
