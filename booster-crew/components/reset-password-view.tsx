"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CrewHubMark } from "@/components/crewhub-logo";
import { PASSWORD_MIN } from "@/lib/account";

/** 비밀번호 재설정 — 유효한 일회용 토큰으로 새 비밀번호를 입력받는다 */
export function ResetPasswordView({ token, memberName }: { token: string; memberName: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < PASSWORD_MIN) {
      setError(`비밀번호는 ${PASSWORD_MIN}자 이상 입력해 주세요.`);
      return;
    }
    if (password !== password2) {
      setError("비밀번호와 비밀번호 확인이 서로 달라요.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        if (res.status === 410) setExpired(true);
        throw new Error(typeof data.error === "string" ? data.error : "비밀번호를 변경하지 못했습니다.");
      }
      const target = typeof data.redirect === "string" ? data.redirect : "/login?reset=1";
      router.push(target);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "비밀번호를 변경하지 못했습니다.");
      setBusy(false);
    }
  }

  return (
    <div className="panel relative overflow-hidden p-5 sm:p-7">
      <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-sky-100 blur-3xl" />
      <div className="relative flex flex-col items-center text-center">
        <CrewHubMark className="h-12 w-12" />
        <div className="mt-1.5 text-[10px] font-bold tracking-[0.22em] text-blue-500">CREWHUB</div>
        <h1 className="mt-1.5 text-xl font-extrabold text-slate-900 sm:text-2xl">새 비밀번호 설정</h1>
        <p className="mt-1 text-[13px] text-slate-500">
          <b className="text-slate-800">{memberName}</b>님, 새로 사용할 비밀번호를 입력해 주세요. 링크는 한 번만 사용할 수 있어요.
        </p>
      </div>

      {error && (
        <div className="relative mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-600">
          {error}
          {expired && (
            <div className="mt-1.5">
              <Link href="/forgot-password" className="font-bold text-blue-600 hover:underline">
                비밀번호 찾기 다시 요청하기 →
              </Link>
            </div>
          )}
        </div>
      )}

      {!expired && (
        <form id="reset-form" onSubmit={onSubmit} className="relative mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="reset-password">
              새 비밀번호
            </label>
            <input
              id="reset-password"
              type="password"
              className="field"
              placeholder={`${PASSWORD_MIN}자 이상`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="reset-password2">
              새 비밀번호 확인
            </label>
            <input
              id="reset-password2"
              type="password"
              className="field"
              placeholder="다시 입력"
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              autoComplete="new-password"
              required
            />
          </div>
          <button id="reset-submit" type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? "변경 중…" : "비밀번호 변경하기"}
          </button>
        </form>
      )}

      <p className="relative mt-5 text-center text-[12px] text-slate-500">
        <Link href="/login?tab=login" className="font-bold text-blue-600 hover:underline">
          ← 로그인으로 돌아가기
        </Link>
      </p>
    </div>
  );
}
