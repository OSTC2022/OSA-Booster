import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginView } from "@/components/login-view";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "로그인 · 회원가입" };

function sanitizeNext(value: string | undefined): string {
  if (!value) return "";
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/login")) return "";
  return value;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; next?: string; tab?: string; mode?: string; reset?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  const nextPath = sanitizeNext(sp.next);
  // 이미 로그인한 크루원은 크루허브 메인 홈으로 자동 이동 (next가 있으면 그곳으로)
  if (session) redirect(nextPath || "/home");

  const initialCode = (sp.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  const initialMode: "solo" | "join" | "create" =
    sp.mode === "create" || sp.tab === "create"
      ? "create"
      : sp.mode === "join" || sp.tab === "join" || initialCode
        ? "join"
        : "solo";
  const initialTab: "login" | "signup" =
    sp.tab === "login" ? "login" : sp.tab === "signup" || sp.tab === "create" || sp.tab === "join" || initialCode
      ? "signup"
      : "login";
  const notice = sp.reset === "1" ? "비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요." : "";

  return (
    <div className="mx-auto max-w-xl py-4">
      <LoginView
        initialCode={initialCode}
        nextPath={nextPath}
        initialTab={initialTab}
        initialMode={initialMode}
        notice={notice}
      />
    </div>
  );
}
