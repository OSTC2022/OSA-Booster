import type { Metadata } from "next";

import { TossPaymentResult } from "@/components/toss-payment-result";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "결제 승인 — 크루원 스토어", robots: { index: false } };

/** 토스페이먼츠 결제창 성공 리다이렉트: ?paymentKey=...&orderId=CO-...&amount=... */
export default async function TossSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ paymentKey?: string; orderId?: string; amount?: string }>;
}) {
  const sp = await searchParams;
  return (
    <TossPaymentResult
      paymentKey={(sp.paymentKey ?? "").trim()}
      orderId={(sp.orderId ?? "").trim()}
      amount={(sp.amount ?? "").trim()}
    />
  );
}
