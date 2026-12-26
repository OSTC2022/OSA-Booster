import type { Metadata } from "next";

import { ShopOrdersView } from "@/components/shop-orders-view";
import { getSession } from "@/lib/auth";
import { listOrdersForMember } from "@/lib/shop-store-server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "주문 조회 — 크루원 스토어",
  robots: { index: false },
};

export default async function ShopOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ no?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  const orders = session ? await listOrdersForMember(session.member.id) : [];
  return (
    <ShopOrdersView
      initialOrders={orders}
      isLoggedIn={Boolean(session)}
      memberName={session?.member.name ?? ""}
      prefillOrderNo={(sp.no ?? "").trim().toUpperCase()}
    />
  );
}
