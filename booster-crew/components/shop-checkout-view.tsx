"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import { useShopCart } from "@/components/shop-cart";
import {
  computeCartSummary,
  formatPhoneKr,
  formatWon,
  validateCheckoutInput,
  type StoreOrderView,
} from "@/lib/shop-store";
import { TOSS_PG_PENDING_LABEL, requestTossCardPayment } from "@/lib/toss-payments";

export type ShopCheckoutPrefill = { name: string; phone: string; email: string; memberId: string | null };
export type ShopCheckoutToss = { enabled: boolean; clientKey: string };

export function ShopCheckoutView({
  prefill,
  toss,
}: {
  prefill: ShopCheckoutPrefill;
  toss: ShopCheckoutToss;
}) {
  const cart = useShopCart();
  const [buyerName, setBuyerName] = useState(prefill.name);
  const [buyerPhone, setBuyerPhone] = useState(prefill.phone ? formatPhoneKr(prefill.phone) : "");
  const [buyerEmail, setBuyerEmail] = useState(prefill.email);
  const [sameAsBuyer, setSameAsBuyer] = useState(true);
  const [receiverName, setReceiverName] = useState("");
  const [receiverPhone, setReceiverPhone] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [address1, setAddress1] = useState("");
  const [address2, setAddress2] = useState("");
  const [deliveryMemo, setDeliveryMemo] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"bank_transfer" | "toss_card">(
    toss.enabled ? "toss_card" : "bank_transfer",
  );
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState<StoreOrderView | null>(null);
  const submitRef = useRef<HTMLButtonElement | null>(null);

  const summary = useMemo(() => computeCartSummary(cart.lines), [cart.lines]);

  const effectiveReceiver = sameAsBuyer
    ? { receiverName: buyerName, receiverPhone: buyerPhone, zipCode, address1, address2, deliveryMemo }
    : { receiverName, receiverPhone, zipCode, address1, address2, deliveryMemo };

  async function submitOrder() {
    if (submitting) return;
    setError(null);
    if (cart.lines.length === 0) {
      setError("장바구니가 비어 있어요.");
      return;
    }
    const check = validateCheckoutInput({ buyerName, buyerPhone, buyerEmail, ...effectiveReceiver });
    if (!check.ok) {
      setError(check.error);
      return;
    }
    if (!agreed) {
      setError("주문 내용을 확인했으며 결제에 동의해 주세요.");
      return;
    }
    if (paymentMethod === "toss_card" && !toss.enabled) {
      setError("PG 연동 준비 중이에요 — 무통장입금으로 주문해 주세요.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/shop/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.lines.map((l) => ({ productId: l.productId, optionLabel: l.optionLabel, qty: l.qty })),
          paymentMethod,
          buyerName,
          buyerPhone,
          buyerEmail,
          ...effectiveReceiver,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; order?: StoreOrderView };
      if (!res.ok || data.ok !== true || !data.order) {
        throw new Error(data.error ?? "주문을 접수하지 못했습니다.");
      }
      const order = data.order;
      if (paymentMethod === "bank_transfer") {
        cart.clear();
        setCompleted(order);
        setSubmitting(false);
        return;
      }
      // 토스페이먼츠 결제창 → 성공 리다이렉트(successUrl) → /api/shop/payments/toss/confirm 서버 승인
      const orderName =
        order.items.length > 1
          ? `${order.items[0].title} 외 ${order.items.length - 1}건`
          : (order.items[0]?.title ?? "크루원 스토어 주문");
      await requestTossCardPayment({
        clientKey: toss.clientKey,
        orderId: order.orderNo,
        orderName,
        amount: order.totalKrw,
        customerKey: prefill.memberId ?? `GUEST-${order.buyerPhone}`,
        customerName: order.buyerName,
        customerEmail: order.buyerEmail ?? undefined,
        customerPhone: order.buyerPhone,
        successUrl: `${window.location.origin}/shop/payments/toss/success`,
        failUrl: `${window.location.origin}/shop/payments/toss/fail`,
      });
      // 결제창이 열리면 아래 코드는 실행되지 않는다(리다이렉트 또는 사용자 취소 오류)
    } catch (err) {
      setError(err instanceof Error ? err.message : "결제를 진행하지 못했습니다.");
      setSubmitting(false);
    }
  }

  /* ── 주문 완료 화면 (무통장입금) ─────────────────────────────────────── */
  if (completed) {
    const hasAccount = completed.bankInstructions.some((b) => b.bankAccount);
    return (
      <div className="mx-auto max-w-2xl space-y-4" data-testid="shop-order-complete">
        <section className="panel relative overflow-hidden p-5 text-center sm:p-7">
          <div className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-emerald-100 blur-3xl" />
          <div className="relative">
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-[28px]" aria-hidden="true">
              ✅
            </span>
            <h1 className="mt-3 text-[20px] font-extrabold text-slate-900">주문이 접수되었습니다</h1>
            <p className="mt-1 text-[12.5px] text-slate-500">
              아래 계좌로 입금해 주시면 입금 확인 후 상품 준비가 시작됩니다.
            </p>
            <div className="mt-3 inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-[#f2f7ff] px-4 py-2">
              <span className="text-[11px] font-bold text-slate-500">주문번호</span>
              <span className="font-mono text-[15px] font-extrabold tracking-wide text-blue-700" data-testid="shop-order-no">
                {completed.orderNo}
              </span>
            </div>
          </div>
        </section>

        {/* 입금 계좌 */}
        <section className="panel p-4 sm:p-5" data-testid="shop-bank-instructions">
          <h2 className="text-[15px] font-extrabold text-slate-900">🏦 입금 계좌 안내</h2>
          {hasAccount ? (
            <ul className="mt-3 space-y-2.5">
              {completed.bankInstructions.map((b, i) => (
                <li key={`${b.sellerName}-${i}`} className="rounded-2xl border border-blue-200 bg-blue-50/60 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-extrabold text-blue-700">
                      {b.isOfficial ? "크루원 공식 계좌" : `${b.sellerName} 계좌`}
                    </span>
                    <span className="text-[14px] font-extrabold text-slate-900 tabular-nums">{formatWon(b.amount)}</span>
                  </div>
                  {b.bankAccount ? (
                    <div className="mt-1 text-[14px] font-extrabold text-slate-900" data-testid="shop-bank-account">
                      {b.bankName} {b.bankAccount}
                      {b.bankHolder ? <span className="ml-1 text-[12px] font-bold text-slate-500">(예금주 {b.bankHolder})</span> : null}
                    </div>
                  ) : (
                    <p className="mt-1 text-[12px] font-semibold text-slate-600">
                      입금 계좌 정보가 아직 등록되지 않았어요. 판매자에게 주문번호를 알려 주시면 계좌를 안내해 드립니다.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[12.5px] text-slate-600">
              입금 계좌 정보가 아직 등록되지 않았어요. 주문번호를 판매자 CS로 알려 주시면 계좌를 안내해 드립니다.
            </p>
          )}
          <p className="mt-3 text-[11.5px] leading-relaxed text-slate-500">
            · 입금자명은 주문자 이름(<b className="text-slate-700">{completed.buyerName}</b>)과 같게 해 주세요.
            <br />· 총 입금 금액은 <b className="text-blue-700">{formatWon(completed.totalKrw)}</b> 입니다. (상품 {formatWon(completed.subtotalKrw)} + 배송비{" "}
            {completed.shippingFeeKrw === 0 ? "무료" : formatWon(completed.shippingFeeKrw)})
          </p>
        </section>

        {/* 주문 요약 */}
        <section className="panel p-4 sm:p-5">
          <h2 className="text-[15px] font-extrabold text-slate-900">🧾 주문 내역</h2>
          <ul className="mt-2.5 space-y-2">
            {completed.items.map((it) => (
              <li key={it.id} className="flex items-start justify-between gap-3 rounded-xl bg-[#f7fbff] px-3 py-2.5 text-[12.5px]">
                <div className="min-w-0">
                  <p className="truncate font-extrabold text-slate-900">{it.title}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                    {it.optionLabel ? `${it.optionLabel} · ` : ""}
                    {formatWon(it.unitPriceKrw)} × {it.qty}개
                  </p>
                </div>
                <span className="shrink-0 font-extrabold text-slate-900 tabular-nums">{formatWon(it.lineTotalKrw)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 rounded-xl bg-[#f2f7ff] px-3 py-2.5 text-[12px] font-semibold text-slate-600">
            <p className="font-extrabold text-slate-800">🚚 배송지</p>
            <p className="mt-1">
              {completed.receiverName} · {formatPhoneKr(completed.receiverPhone)}
              <br />
              {completed.zipCode ? `(${completed.zipCode}) ` : ""}
              {completed.address1} {completed.address2 ?? ""}
              {completed.deliveryMemo ? ` · ${completed.deliveryMemo}` : ""}
            </p>
          </div>
        </section>

        <div className="flex gap-2">
          <Link
            href={completed.buyerMemberId ? "/shop/orders" : `/shop/orders?no=${completed.orderNo}`}
            data-testid="shop-complete-orders-link"
            className="btn-ghost flex-1 !py-3 !text-[13px]"
          >
            주문 조회
          </Link>
          <Link href="/shop" className="btn-primary flex-1 !py-3 !text-[13px]">
            쇼핑 계속하기
          </Link>
        </div>
      </div>
    );
  }

  /* ── 빈 장바구니 ─────────────────────────────────────────────────────── */
  if (cart.ready && cart.lines.length === 0) {
    return (
      <div className="panel mx-auto max-w-lg px-6 py-14 text-center" data-testid="shop-checkout-empty">
        <span className="text-[42px]" aria-hidden="true">
          🛒
        </span>
        <h1 className="mt-2 text-[17px] font-extrabold text-slate-900">장바구니가 비어 있어요</h1>
        <p className="mt-1 text-[12.5px] text-slate-500">마음에 드는 러닝 뉴트리션·기어를 담아 주세요.</p>
        <Link href="/shop" className="btn-primary mt-4 !px-5 !py-2.5 !text-[13px]">
          러닝 스토어 가기
        </Link>
      </div>
    );
  }

  const receiverFields = sameAsBuyer ? null : (
    <div className="grid gap-2.5 sm:grid-cols-2">
      <label className="block">
        <span className="text-[11px] font-bold text-slate-500">받는 분 성함 *</span>
        <input
          value={receiverName}
          onChange={(e) => setReceiverName(e.target.value)}
          placeholder="받는 분 이름"
          data-testid="shop-checkout-receiver-name"
          className="field mt-1 !py-2.5 !text-[13px]"
        />
      </label>
      <label className="block">
        <span className="text-[11px] font-bold text-slate-500">받는 분 연락처 *</span>
        <input
          value={receiverPhone}
          onChange={(e) => setReceiverPhone(e.target.value)}
          placeholder="010-0000-0000"
          inputMode="tel"
          data-testid="shop-checkout-receiver-phone"
          className="field mt-1 !py-2.5 !text-[13px] tabular-nums"
        />
      </label>
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-3.5" data-testid="shop-checkout-page">
      <div className="flex items-center gap-2">
        <Link
          href="/shop"
          className="inline-flex h-9 items-center gap-1 rounded-xl border border-sky-200 bg-white px-3 text-[12px] font-extrabold text-slate-700 hover:bg-sky-50 hover:text-blue-700"
        >
          ← 스토어
        </Link>
        <h1 className="text-[19px] font-extrabold tracking-tight text-slate-900">주문 · 결제</h1>
      </div>

      {/* 주문 상품 요약 */}
      <section className="panel p-4 sm:p-5" data-testid="shop-checkout-summary">
        <h2 className="text-[14px] font-extrabold text-slate-900">주문 상품 {summary.count}개</h2>
        <ul className="mt-2.5 space-y-2">
          {cart.lines.map((l) => (
            <li
              key={`${l.productId}::${l.optionLabel ?? ""}`}
              className="flex items-center gap-3 rounded-xl bg-[#f7fbff] px-2.5 py-2"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white">
                {l.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={l.image} alt={l.name} className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[22px]" aria-hidden="true">
                    {l.emoji || "👟"}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-extrabold text-slate-900">{l.name}</p>
                <p className="truncate text-[11px] font-semibold text-slate-500">
                  🏪 {l.sellerName}
                  {l.optionLabel ? ` · ${l.optionLabel}` : ""} · {formatWon(l.unitPrice)} × {l.qty}개
                </p>
              </div>
              <span className="shrink-0 text-[12.5px] font-extrabold text-slate-900 tabular-nums">
                {formatWon(l.unitPrice * l.qty)}
              </span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 border-t border-sky-100 pt-3 text-[12.5px]">
          <div className="flex justify-between text-slate-600">
            <dt>상품 합계</dt>
            <dd className="tabular-nums">{formatWon(summary.subtotal)}</dd>
          </div>
          <div className="flex justify-between text-slate-600">
            <dt>배송비</dt>
            <dd className="tabular-nums">{summary.shippingFee === 0 ? "무료" : formatWon(summary.shippingFee)}</dd>
          </div>
          <div className="flex justify-between pt-1 text-[15px] font-extrabold text-slate-900">
            <dt>총 결제 금액</dt>
            <dd className="text-blue-700 tabular-nums" data-testid="shop-checkout-total">
              {formatWon(summary.total)}
            </dd>
          </div>
        </dl>
      </section>

      {/* 주문자 정보 */}
      <section className="panel p-4 sm:p-5">
        <h2 className="text-[14px] font-extrabold text-slate-900">주문자 정보</h2>
        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">주문자 이름 *</span>
            <input
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              placeholder="이름"
              data-testid="shop-checkout-buyer-name"
              className="field mt-1 !py-2.5 !text-[13px]"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold text-slate-500">연락처 *</span>
            <input
              value={buyerPhone}
              onChange={(e) => setBuyerPhone(e.target.value)}
              placeholder="010-0000-0000"
              inputMode="tel"
              data-testid="shop-checkout-buyer-phone"
              className="field mt-1 !py-2.5 !text-[13px] tabular-nums"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-[11px] font-bold text-slate-500">이메일 (선택 · 주문 안내용)</span>
            <input
              value={buyerEmail}
              onChange={(e) => setBuyerEmail(e.target.value)}
              placeholder="name@example.com"
              type="email"
              data-testid="shop-checkout-buyer-email"
              className="field mt-1 !py-2.5 !text-[13px]"
            />
          </label>
        </div>
      </section>

      {/* 배송지 */}
      <section className="panel p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[14px] font-extrabold text-slate-900">배송지 정보</h2>
          <label className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-slate-600">
            <input
              type="checkbox"
              checked={sameAsBuyer}
              onChange={(e) => setSameAsBuyer(e.target.checked)}
              data-testid="shop-checkout-same-as-buyer"
              className="h-4 w-4 accent-blue-600"
            />
            주문자 정보와 동일
          </label>
        </div>
        <div className="mt-2.5 space-y-2.5">
          {receiverFields}
          <div className="grid gap-2.5 sm:grid-cols-[140px_1fr]">
            <label className="block">
              <span className="text-[11px] font-bold text-slate-500">우편번호 (선택)</span>
              <input
                value={zipCode}
                onChange={(e) => setZipCode(e.target.value)}
                placeholder="12345"
                inputMode="numeric"
                data-testid="shop-checkout-zip"
                className="field mt-1 !py-2.5 !text-[13px] tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold text-slate-500">기본 주소 *</span>
              <input
                value={address1}
                onChange={(e) => setAddress1(e.target.value)}
                placeholder="도로명 주소"
                data-testid="shop-checkout-address1"
                className="field mt-1 !py-2.5 !text-[13px]"
              />
            </label>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] font-bold text-slate-500">상세 주소</span>
              <input
                value={address2}
                onChange={(e) => setAddress2(e.target.value)}
                placeholder="동 · 호수"
                data-testid="shop-checkout-address2"
                className="field mt-1 !py-2.5 !text-[13px]"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold text-slate-500">배송 메모</span>
              <input
                value={deliveryMemo}
                onChange={(e) => setDeliveryMemo(e.target.value)}
                placeholder="예: 문 앞에 놓아 주세요"
                data-testid="shop-checkout-memo"
                className="field mt-1 !py-2.5 !text-[13px]"
              />
            </label>
          </div>
        </div>
      </section>

      {/* 결제 수단 */}
      <section className="panel p-4 sm:p-5" data-testid="shop-payment-methods">
        <h2 className="text-[14px] font-extrabold text-slate-900">결제 수단</h2>
        <div className="mt-2.5 space-y-2">
          {/* 토스페이먼츠 카드 · 간편결제 */}
          <div
            className={`rounded-2xl border-2 p-3.5 transition ${
              paymentMethod === "toss_card" && toss.enabled
                ? "border-blue-600 bg-blue-50/60"
                : "border-sky-100 bg-white"
            }`}
            data-testid="shop-payment-toss"
            data-enabled={toss.enabled ? "true" : "false"}
          >
            <button
              type="button"
              onClick={() => toss.enabled && setPaymentMethod("toss_card")}
              aria-pressed={paymentMethod === "toss_card"}
              className="flex w-full items-start gap-2.5 text-left"
            >
              <span
                className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                  paymentMethod === "toss_card" && toss.enabled ? "border-blue-600" : "border-slate-300"
                }`}
              >
                {paymentMethod === "toss_card" && toss.enabled ? (
                  <span className="h-2 w-2 rounded-full bg-blue-600" />
                ) : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5 text-[13px] font-extrabold text-slate-900">
                  💳 신용·체크카드 / 간편결제
                  <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[9.5px] font-extrabold text-white">토스페이먼츠</span>
                </span>
                <span className="mt-0.5 block text-[11.5px] font-semibold text-slate-500">
                  토스페이먼츠 v2 결제창에서 카드·간편결제로 안전하게 결제합니다.
                </span>
              </span>
            </button>

            {!toss.enabled ? (
              <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5" data-testid="shop-payment-pg-pending">
                <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-extrabold text-amber-800">
                  <span aria-hidden="true">🛠️</span> {TOSS_PG_PENDING_LABEL}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-700">
                  카드 결제는 토스페이먼츠 키가 등록되는 즉시 자동으로 열려요. 지금은 무통장입금으로 주문해 주세요.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod("bank_transfer");
                    submitRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}
                  data-testid="shop-checkout-bank-cta"
                  className="mt-2 inline-flex items-center rounded-lg bg-amber-500 px-3 py-1.5 text-[11.5px] font-extrabold text-white transition hover:bg-amber-600"
                >
                  무통장입금으로 주문하기
                </button>
              </div>
            ) : null}
          </div>

          {/* 무통장입금 */}
          <button
            type="button"
            onClick={() => setPaymentMethod("bank_transfer")}
            aria-pressed={paymentMethod === "bank_transfer"}
            data-testid="shop-payment-bank"
            className={`flex w-full items-start gap-2.5 rounded-2xl border-2 p-3.5 text-left transition ${
              paymentMethod === "bank_transfer" ? "border-blue-600 bg-blue-50/60" : "border-sky-100 bg-white"
            }`}
          >
            <span
              className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                paymentMethod === "bank_transfer" ? "border-blue-600" : "border-slate-300"
              }`}
            >
              {paymentMethod === "bank_transfer" ? <span className="h-2 w-2 rounded-full bg-blue-600" /> : null}
            </span>
            <span className="min-w-0 flex-1">
              <span className="text-[13px] font-extrabold text-slate-900">🏦 무통장입금 (계좌이체)</span>
              <span className="mt-0.5 block text-[11.5px] font-semibold text-slate-500">
                주문 후 안내되는 계좌로 입금해 주세요. 입금 확인 후 상품 준비가 시작됩니다.
              </span>
            </span>
          </button>
        </div>

        <label className="mt-3 flex items-start gap-2 text-[12px] font-semibold text-slate-600">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            data-testid="shop-checkout-agree"
            className="mt-0.5 h-4 w-4 accent-blue-600"
          />
          <span>
            주문 내용을 확인했으며 결제에 동의합니다. <b className="text-slate-800">(필수)</b>
          </span>
        </label>
      </section>

      {error ? (
        <div
          role="alert"
          data-testid="shop-checkout-error"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] font-bold text-red-600"
        >
          {error}
        </div>
      ) : null}

      <button
        ref={submitRef}
        type="button"
        onClick={() => void submitOrder()}
        disabled={submitting}
        data-testid="shop-checkout-submit"
        className="btn-primary w-full !py-3.5 !text-[15px]"
      >
        {submitting
          ? "처리 중…"
          : paymentMethod === "bank_transfer"
            ? `${formatWon(summary.total)} 무통장입금 주문하기`
            : `${formatWon(summary.total)} 결제하기`}
      </button>
      <p className="pb-2 text-center text-[10.5px] text-slate-400">
        주문 정보는 주문번호와 연락처로 언제든 조회할 수 있어요.
      </p>
    </div>
  );
}
