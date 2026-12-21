"use client";

import Link from "next/link";
import { useState } from "react";

import { CrewHubMark } from "@/components/crewhub-logo";

/** 비밀번호 찾기 — 아이디(또는 이메일) + 이름 + 연락처(또는 이메일) 확인 후 재설정 링크 발송 안내 */
export function ForgotPasswordView() {
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!username.trim() || name.trim().length < 2 || !contact.trim()) {
      setError("아이디(또는 이메일)·이름·연락처(또는 이메일)를 모두 입력해 주세요.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, name, contact }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "요청을 처리하지 못했습니다.");
      }
      setMessage(typeof data.message === "string" ? data.message : "요청을 처리했습니다.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "요청을 처리하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel relative overflow-hidden p-5 sm:p-7">
      <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-sky-100 blur-3xl" />
      <div className="relative flex flex-col items-center text-center">
        <CrewHubMark className="h-12 w-12" />
        <div className="mt-1.5 text-[10px] font-bold tracking-[0.22em] text-blue-500">CREWHUB</div>
        <h1 className="mt-1.5 text-xl font-extrabold text-slate-900 sm:text-2xl">비밀번호 찾기</h1>
        <p className="mt-1 text-[13px] text-slate-500">
          가입할 때 입력한 아이디·이름·연락처(또는 이메일)를 확인한 뒤, 비밀번호를 새로 설정할 수 있는 링크를 보내드립니다.
        </p>
      </div>

      {error && (
        <div className="relative mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-600">
          {error}
        </div>
      )}
      {message && (
        <div className="relative mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-[13px] leading-relaxed font-semibold text-emerald-800">
          {message}
          <p className="mt-1 text-[11.5px] font-normal text-emerald-700">
            재설정 링크는 30분 동안 한 번만 사용할 수 있습니다. 발송 설정 전이라면 소속 크루장·운영자에게 재설정 링크
            전달을 문의해 주세요.
          </p>
        </div>
      )}

      <form id="forgot-form" onSubmit={onSubmit} className="relative mt-5 space-y-4">
        <div>
          <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="forgot-username">
            아이디 (또는 이메일)
          </label>
          <input
            id="forgot-username"
            className="field"
            placeholder="가입할 때 쓴 아이디 또는 이메일"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
        </div>
        <div>
          <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="forgot-name">
            이름
          </label>
          <input
            id="forgot-name"
            className="field"
            placeholder="예) 홍길동"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            required
          />
        </div>
        <div>
          <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="forgot-contact">
            연락처 (또는 이메일)
          </label>
          <input
            id="forgot-contact"
            className="field"
            placeholder="010-1234-5678 또는 이메일"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            autoComplete="tel"
            required
          />
          <p className="mt-1 text-[11px] text-slate-400">가입할 때 등록한 연락처 또는 이메일과 같아야 확인됩니다.</p>
        </div>
        <button id="forgot-submit" type="submit" className="btn-primary w-full" disabled={busy}>
          {busy ? "확인 중…" : "재설정 링크 받기"}
        </button>
      </form>

      <p className="relative mt-5 text-center text-[12px] text-slate-500">
        <Link href="/login?tab=login" className="font-bold text-blue-600 hover:underline">
          ← 로그인으로 돌아가기
        </Link>
      </p>
    </div>
  );
}
