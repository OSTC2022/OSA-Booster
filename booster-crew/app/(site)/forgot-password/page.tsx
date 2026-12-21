import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ForgotPasswordView } from "@/components/forgot-password-view";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "비밀번호 찾기" };

export default async function ForgotPasswordPage() {
  const session = await getSession();
  if (session) redirect("/home");

  return (
    <div className="mx-auto max-w-xl py-4">
      <ForgotPasswordView />
    </div>
  );
}
