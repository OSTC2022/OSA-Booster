import type { Metadata } from "next";

import { LoginView } from "@/components/login-view";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "참여 / 로그인" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; next?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  if (session) redirect("/me");
  return (
    <div className="mx-auto max-w-xl py-4">
      <LoginView initialCode={(sp.code ?? "").toUpperCase()} nextPath={sp.next ?? ""} />
    </div>
  );
}
