/**
 * 토스페이먼츠 v2 결제창 어댑터 (클라이언트 전용)
 *  · NEXT_PUBLIC_TOSS_CLIENT_KEY + 서버 TOSS_SECRET_KEY 가 모두 있을 때만 실제 결제창이 열린다.
 *  · 키가 없으면 결제창을 띄우지 않는다 — 가짜 결제 성공으로 넘어가는 경로는 없다.
 */

export const TOSS_SDK_URL = "https://js.tosspayments.com/v2/standard";

type TossRequestPayment = Record<string, unknown> & {
  method: string;
  amount: { currency: "KRW"; value: number };
  orderId: string;
  orderName: string;
  successUrl: string;
  failUrl: string;
};

type TossPaymentsSdk = (clientKey: string) => {
  payment: (opts: { customerKey: string }) => {
    requestPayment: (req: TossRequestPayment) => Promise<void>;
  };
};

declare global {
  interface Window {
    TossPayments?: TossPaymentsSdk;
  }
}

/** /api/shop/payments/config 응답 */
export type TossClientConfig = {
  enabled: boolean;
  clientKey: string;
};

export async function loadTossPaymentsSdk(): Promise<void> {
  if (typeof window === "undefined") {
    throw new Error("토스페이먼츠 결제창은 브라우저에서만 열 수 있습니다.");
  }
  if (window.TossPayments) return;
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${TOSS_SDK_URL}"]`);
    if (existing) {
      if (window.TossPayments) return resolve();
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("토스페이먼츠 결제창을 불러오지 못했습니다.")), {
        once: true,
      });
      return;
    }
    const script = document.createElement("script");
    script.src = TOSS_SDK_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("토스페이먼츠 결제창을 불러오지 못했습니다."));
    document.head.appendChild(script);
  });
  if (!window.TossPayments) {
    throw new Error("토스페이먼츠 결제창을 불러오지 못했습니다.");
  }
}

export type TossCardPaymentParams = {
  clientKey: string;
  orderId: string;
  orderName: string;
  amount: number;
  customerKey: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  successUrl: string;
  failUrl: string;
};

/**
 * 신용·체크카드 결제창 호출 — 성공 시 브라우저가 successUrl 로 리다이렉트(paymentKey·orderId·amount 쿼리).
 * 그 페이지에서 /api/shop/payments/toss/confirm 으로 서버 승인을 받아야 결제가 완료된다.
 */
export async function requestTossCardPayment(params: TossCardPaymentParams): Promise<void> {
  await loadTossPaymentsSdk();
  const TossPayments = window.TossPayments;
  if (!TossPayments) throw new Error("토스페이먼츠 결제창을 불러오지 못했습니다.");
  const tossPayments = TossPayments(params.clientKey);
  const payment = tossPayments.payment({ customerKey: params.customerKey });
  const phoneDigits = (params.customerPhone ?? "").replace(/[^0-9]/g, "");
  await payment.requestPayment({
    method: "CARD",
    amount: { currency: "KRW", value: params.amount },
    orderId: params.orderId,
    orderName: params.orderName,
    successUrl: params.successUrl,
    failUrl: params.failUrl,
    customerName: params.customerName,
    customerEmail: params.customerEmail || undefined,
    customerMobilePhone: phoneDigits || undefined,
    card: {
      useEscrow: false,
      flowMode: "DEFAULT",
      useCardPoint: false,
      useInstallment: false,
      useInterestFreeInstallment: false,
    },
  });
}

export const TOSS_PG_PENDING_LABEL = "PG 연동 준비 중 — 키 등록 시 즉시 개통";
