"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { IconArrowRight, IconCode, IconX } from "@/components/crewhub-icons";

function normalizeCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

/** 크루 코드를 확인한 뒤 로그인/가입 화면으로 이동 — 가입 완료 시 해당 크루방으로 자동 입장 */
export function CrewCodeForm({
  autoFocus = false,
  inputId = "landing-crew-code",
  onDone,
}: {
  autoFocus?: boolean;
  inputId?: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeCode(code);
    if (normalized.length < 4) {
      setError("크루 코드를 정확히 입력해 주세요. (영문·숫자 4~8자)");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/crews/lookup?code=${encodeURIComponent(normalized)}`);
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "크루 코드를 확인해 주세요.");
      }
      onDone?.();
      router.push(`/login?code=${encodeURIComponent(normalized)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "크루 코드를 확인해 주세요.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="w-full">
      <label htmlFor={inputId} className="sr-only">
        크루 코드
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <IconCode className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
          <input
            ref={inputRef}
            id={inputId}
            value={code}
            onChange={(e) => {
              setCode(normalizeCode(e.target.value));
              setError(null);
            }}
            placeholder="크루 코드 (예: RUNCREW)"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={8}
            className="w-full rounded-2xl border border-slate-200 bg-white py-3.5 pr-4 pl-10 font-mono text-[16px] font-bold tracking-[0.14em] text-slate-900 uppercase placeholder:font-sans placeholder:text-[14px] placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="group inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-brand-600 px-5 py-3.5 text-[14.5px] font-extrabold text-white shadow-[0_14px_28px_-14px_rgba(37,99,235,0.55)] transition hover:bg-brand-700 disabled:opacity-60"
        >
          {busy ? "크루 확인 중…" : "크루 확인 후 입장"}
          {!busy && <IconArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />}
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-[12.5px] font-bold text-red-600">
          {error}
        </p>
      ) : (
        <p className="mt-2 text-[12px] text-slate-400">
          코드가 확인되면 회원가입(또는 로그인) 후 바로 그 크루방으로 들어갑니다.
        </p>
      )}
    </form>
  );
}

export function CrewCodeJoinButton({
  label = "크루 코드로 시작하기",
  className = "group inline-flex items-center justify-center gap-2 rounded-2xl bg-brand-600 px-5 py-4 text-[14.5px] leading-snug font-extrabold text-white shadow-[0_18px_36px_-16px_rgba(37,99,235,0.55)] transition hover:bg-brand-700 active:scale-[0.99] sm:px-6 sm:text-[16px]",
}: {
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
        <IconArrowRight className="h-4.5 w-4.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/55 p-4 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="crew-code-dialog-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="animate-pop relative w-full max-w-md rounded-3xl bg-white p-6 shadow-card sm:p-7">
            <button
              type="button"
              aria-label="닫기"
              onClick={() => setOpen(false)}
              className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <IconX className="h-4.5 w-4.5" />
            </button>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
              <IconCode className="h-6 w-6" />
            </span>
            <h2 id="crew-code-dialog-title" className="mt-4 text-[22px] font-extrabold tracking-tight text-slate-950">
              크루 코드로 시작하기
            </h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-slate-500">
              크루장에게 받은 <b className="text-slate-800">크루 코드</b>를 입력하면 확인 후, 회원가입 화면에서
              계정을 만들고 <b className="text-slate-800">그 크루방으로 바로</b> 들어갑니다.
            </p>
            <div className="mt-5">
              <CrewCodeForm autoFocus inputId="dialog-crew-code" onDone={() => setOpen(false)} />
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
