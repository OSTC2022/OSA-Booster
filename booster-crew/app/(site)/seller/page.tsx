import type { Metadata } from "next";
import Link from "next/link";

import { SellerCenterView } from "@/components/seller-center-view";
import { getSession } from "@/lib/auth";
import { getSellerByMember } from "@/lib/seller-server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "판매자 센터 — 크루원 스토어",
  robots: { index: false },
};

export default async function SellerPage() {
  const session = await getSession();

  if (!session) {
    return (
      <div className="panel mx-auto max-w-lg px-6 py-14 text-center" data-testid="seller-gate-login">
        <span className="text-[42px]" aria-hidden="true">
          🏪
        </span>
        <h1 className="mt-2 text-[18px] font-extrabold text-slate-900">판매자 센터</h1>
        <p className="mt-1 text-[12.5px] text-slate-500">판매자 전용 공간이에요. 먼저 로그인해 주세요.</p>
        <Link href="/login?next=/seller" className="btn-primary mt-4 !px-5 !py-2.5 !text-[13px]">
          로그인하고 판매자 센터 열기
        </Link>
      </div>
    );
  }

  const seller = await getSellerByMember(session.member.id);

  if (!seller) {
    return (
      <div className="panel mx-auto max-w-lg px-6 py-14 text-center" data-testid="seller-gate-not-seller">
        <span className="text-[42px]" aria-hidden="true">
          🏪
        </span>
        <h1 className="mt-2 text-[18px] font-extrabold text-slate-900">판매자 전용 공간이에요</h1>
        <p className="mt-1.5 text-[13px] font-bold text-slate-600">총관리자의 판매자 지정이 필요한 전용 공간이에요.</p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          {session.member.name} 님은 아직 판매자로 지정되지 않았어요.
          <br />
          아미노산·에너지젤·러닝기어를 판매하려면 크루원 운영자에게 문의해 주세요.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Link href="/shop" className="btn-ghost !px-4 !py-2.5 !text-[13px]">
            🛒 러닝 스토어
          </Link>
          <Link href="/shop" data-testid="seller-gate-inquiry-link" className="btn-primary !px-4 !py-2.5 !text-[13px]">
            🤝 입점·제휴 문의하기
          </Link>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          스토어 상단 ‘🤝 입점·제휴 문의’에서 입점 문의를 남겨 주세요.
        </p>
      </div>
    );
  }

  if (seller.status !== "active") {
    return (
      <div className="panel mx-auto max-w-lg px-6 py-14 text-center" data-testid="seller-gate-suspended">
        <span className="text-[42px]" aria-hidden="true">
          ⏸️
        </span>
        <h1 className="mt-2 text-[18px] font-extrabold text-slate-900">판매가 정지된 판매자 계정이에요</h1>
        <p className="mt-1 text-[12.5px] text-slate-500">
          {seller.storeName} · 판매 정지 상태입니다. 크루원 운영자에게 문의해 주세요.
        </p>
        <Link href="/shop" className="btn-ghost mt-4 !px-4 !py-2.5 !text-[13px]">
          러닝 스토어 보기
        </Link>
      </div>
    );
  }

  return <SellerCenterView memberName={session.member.name} />;
}
