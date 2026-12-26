"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useShopCart } from "@/components/shop-cart";
import { formatWon } from "@/lib/shop-store";

type State =
  | { phase: "confirming" }
  | { phase: "done"; orderNo: string; amount: number | null }
  | { phase: "error"; message: string };

/** 토스페이먼츠 결제창 성공 리다이렉트 처리 — 서버 승인(/api/shop/payments/toss/confirm) 후 결과 표시 */
export function TossPaymentResult({
  paymentKey,
  orderId,
  amount,
}: {
  paymentKey: string;
  orderId: string;
  amount: string;
}) {
  const cart = useShopCart();
  const [state, setState] = useState<State>({ phase: "confirming" });
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    (async () => {
      try {
        if (!paymentKey || !orderId) {
          throw new Error("결제 승인 정보가 없습니다.");
        }
        const res = await fetch("/api/shop/payments/toss/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentKey, orderId, amount: Number(amount) }),
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; orderNo?: string };
        if (!res.ok || data.ok !== true) throw new Error(data.error ?? "결제 승인에 실패했습니다.");
        cart.clear();
        setState({ phase: "done", orderNo: data.orderNo ?? orderId, amount: Number(amount) || null });
      } catch (err) {
        setState({ phase: "error", message: err instanceof Error ? err.message : "결제 승인에 실패했습니다." });
      }
    })();
  }, [paymentKey, orderId, amount, cart]);

  if (state.phase === "confirming") {
    return (
      <div className="panel mx-auto max-w-lg px-6 py-14 text-center" data-testid="toss-confirming">
        <span className="inline-block h-7 w-7 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" aria-hidden="true" />
        <p className="mt-3 text-[13.5px] font-extrabold text-slate-800">결제 승인 중…</p>
        <p className="mt-1 text-[12px] text-slate-500">잠시만 기다려 주세요. 창을 닫지 마세요.</p>
      </div>
    );
  }

  if (state.phase === "error") {
    return (
      <div className="panel mx-auto max-w-lg px-6 py-12 text-center" data-testid="toss-failed">
        <span className="text-[40px]" aria-hidden="true">
          ⚠️
        </span>
        <h1 className="mt-2 text-[17px] font-extrabold text-slate-900">결제 승인에 실패했어요</h1>
        <p className="mt-1 text-[12.5px] font-semibold text-red-600">{state.message}</p>
        <p className="mt-2 text-[11.5px] text-slate-500">카드 승인은 되지 않았습니다. 다시 시도하거나 무통장입금으로 주문해 주세요.</p>
        <div className="mt-4 flex justify-center gap-2">
          <Link href="/shop/checkout" className="btn-ghost !px-4 !py-2.5 !text-[13px]">
            주문서로 돌아가기
          </Link>
          <Link href="/shop" className="btn-primary !px-4 !py-2.5 !text-[13px]">
            러닝 스토어
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="panel mx-auto max-w-lg px-6 py-12 text-center" data-testid="toss-success">
      <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-[28px]" aria-hidden="true">
        ✅
      </span>
      <h1 className="mt-3 text-[19px] font-extrabold text-slate-900">결제가 완료되었습니다</h1>
      <p className="mt-1 text-[12.5px] text-slate-500">주문이 정상적으로 접수되었어요.</p>
      <div className="mt-3 inline-flex items-center gap-2 rounded-2xl bg-[#f2f7ff] px-4 py-2">
        <span className="text-[11px] font-bold text-slate-500">주문번호</span>
        <span className="font-mono text-[15px] font-extrabold text-blue-700">{state.orderNo}</span>
      </div>
      {state.amount ? (
        <div className="mt-2 text-[13px] font-extrabold text-slate-800">결제 금액 {formatWon(state.amount)}</div>
      ) : null}
      <div className="mt-4 flex justify-center gap-2">
        <Link href={`/shop/orders?no=${state.orderNo}`} className="btn-ghost !px-4 !py-2.5 !text-[13px]">
          주문 조회
        </Link>
        <Link href="/shop" className="btn-primary !px-4 !py-2.5 !text-[13px]">
          쇼핑 계속하기
        </Link>
      </div>
    </div>
  );
}
