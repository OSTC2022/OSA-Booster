import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ResetPasswordView } from "@/components/reset-password-view";
import { getSession } from "@/lib/auth";
import { hashResetToken } from "@/lib/password-reset";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "비밀번호 재설정" };

type ResetTokenRow = { id: string; member_id: string; expires_at: string };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  if (session) redirect("/home");

  const token = (sp.token ?? "").trim();
  let memberName: string | null = null;
  let valid = false;

  if (/^[a-f0-9]{32,128}$/i.test(token)) {
    try {
      const db = getDb();
      const nowIso = new Date().toISOString();
      const { data } = await db
        .from("crew_password_reset_tokens")
        .select("id, member_id, expires_at")
        .eq("token_hash", hashResetToken(token))
        .is("used_at", null)
        .gt("expires_at", nowIso)
        .maybeSingle();
      const row = data as ResetTokenRow | null;
      if (row) {
        const { data: member } = await db
          .from("crew_members")
          .select("name")
          .eq("id", row.member_id)
          .maybeSingle();
        memberName = (member as { name: string } | null)?.name ?? "크루원";
        valid = true;
      }
    } catch {
      valid = false;
    }
  }

  if (!valid || !memberName) {
    return (
      <div className="mx-auto max-w-xl py-4">
        <div className="panel p-7 text-center">
          <h1 className="text-lg font-extrabold text-slate-900">재설정 링크가 만료되었거나 이미 사용되었습니다</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
            비밀번호 재설정 링크는 30분 동안 한 번만 사용할 수 있습니다. 비밀번호 찾기를 다시 요청해 주세요.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/forgot-password" className="btn-primary">
              비밀번호 찾기 다시 요청
            </Link>
            <Link href="/login?tab=login" className="btn-ghost">
              로그인으로 돌아가기
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl py-4">
      <ResetPasswordView token={token} memberName={memberName} />
    </div>
  );
}
