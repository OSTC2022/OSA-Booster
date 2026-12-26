import type { Metadata } from "next";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "결제 취소 — 크루원 스토어", robots: { index: false } };

/** 토스페이먼츠 결제창 실패/취소 리다이렉트: ?code=...&message=...&orderId=... */
export default async function TossFailPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; message?: string; orderId?: string }>;
}) {
  const sp = await searchParams;
  const message = (sp.message ?? "").trim() || "결제가 취소되었거나 실패했습니다.";
  return (
    <div className="panel mx-auto max-w-lg px-6 py-12 text-center" data-testid="toss-fail-page">
      <span className="text-[40px]" aria-hidden="true">
        ⚠️
      </span>
      <h1 className="mt-2 text-[17px] font-extrabold text-slate-900">결제가 완료되지 않았어요</h1>
      <p className="mt-1 text-[12.5px] font-semibold text-red-600">{message}</p>
      {sp.code ? <p className="mt-1 text-[11px] font-mono text-slate-400">{sp.code}</p> : null}
      <p className="mt-2 text-[11.5px] text-slate-500">결제는 청구되지 않았습니다. 다시 시도하거나 무통장입금으로 주문해 주세요.</p>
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
