import type { Metadata } from "next";

import { ShopCheckoutView } from "@/components/shop-checkout-view";
import { getSession } from "@/lib/auth";
import { getTossPaymentsConfig } from "@/lib/toss-payments-server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "주문·결제 — 크루원 스토어",
  robots: { index: false },
};

export default async function ShopCheckoutPage() {
  const session = await getSession();
  const toss = getTossPaymentsConfig();
  return (
    <ShopCheckoutView
      prefill={{
        name: session?.member.name ?? "",
        phone: session?.member.phone ?? "",
        email: session?.member.email ?? "",
        memberId: session?.member.id ?? null,
      }}
      toss={{ enabled: toss.enabled, clientKey: toss.enabled ? toss.clientKey : "" }}
    />
  );
}
