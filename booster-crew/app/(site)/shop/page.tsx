import type { Metadata } from "next";

import { ShopStoreView } from "@/components/shop-store-view";
import { getSession } from "@/lib/auth";
import { getSellerByMember } from "@/lib/seller-server";
import { getStoreProducts } from "@/lib/shop-store-server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "크루원 스토어 — 러닝 뉴트리션 · 아미노산 · 기어",
  description:
    "러닝 뉴트리션·아미노산·에너지젤·러닝기어 전문 스토어. 크루원이 인증한 판매자의 정품 상품을 장바구니·주문·배송 조회까지 한 곳에서.",
  alternates: { canonical: "/shop" },
};

export default async function ShopPage() {
  const session = await getSession();
  const [products, seller] = await Promise.all([
    getStoreProducts(),
    session ? getSellerByMember(session.member.id) : Promise.resolve(null),
  ]);

  return (
    <ShopStoreView
      products={products}
      viewer={{
        isLoggedIn: Boolean(session),
        isSeller: Boolean(seller && seller.status === "active"),
      }}
    />
  );
}
