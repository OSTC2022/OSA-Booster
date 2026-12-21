"use client";

import { useState } from "react";

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/**
 * 크루 코드 기본 숨김 → [🔑 크루 코드] 버튼 클릭 시 코드 공개 + 자동 복사 + 완료 안내
 * (코드는 외부에 바로 노출되지 않는다)
 */
export function CrewCodeReveal({
  code,
  inviteLink,
  className = "",
  buttonClassName = "btn-ghost !px-3 !py-1.5 !text-[12px]",
  linkButtonClassName = "btn-ghost !px-2.5 !py-1.5 !text-[11.5px]",
  label = "🔑 크루 코드",
  linkLabel = "🔗 입장 링크 복사",
  testIdPrefix = "crew-code",
  alignEnd = false,
}: {
  code: string;
  inviteLink?: string;
  className?: string;
  buttonClassName?: string;
  linkButtonClassName?: string;
  label?: string;
  linkLabel?: string;
  testIdPrefix?: string;
  alignEnd?: boolean;
}) {
  const [revealed, setRevealed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function revealAndCopy() {
    setRevealed(true);
    const ok = await copyText(code);
    setNotice(
      ok
        ? `코드 ${code} 복사 완료!`
        : `코드 ${code} — 클립보드 복사가 차단되어 코드를 표시했어요.`,
    );
    window.setTimeout(() => setNotice(null), 3500);
  }

  async function copyInviteLink() {
    if (!inviteLink) return;
    const ok = await copyText(inviteLink);
    setNotice(ok ? "초대 링크 복사 완료!" : "링크 복사가 차단되었어요.");
    window.setTimeout(() => setNotice(null), 3500);
  }

  return (
    <div
      className={`flex ${alignEnd ? "flex-col items-end gap-1.5" : "flex-wrap items-center gap-2"} ${className}`}
      data-testid={`${testIdPrefix}-wrap`}
    >
      <div className={`flex flex-wrap gap-1.5 ${alignEnd ? "justify-end" : "items-center gap-2"}`}>
        <button
          type="button"
          data-testid={`${testIdPrefix}-btn`}
          onClick={() => void revealAndCopy()}
          className={buttonClassName}
        >
          {label}
        </button>
        {inviteLink ? (
          <button
            type="button"
            data-testid={`${testIdPrefix}-link-btn`}
            onClick={() => void copyInviteLink()}
            className={linkButtonClassName}
          >
            {linkLabel}
          </button>
        ) : null}
      </div>
      {revealed ? (
        <button
          type="button"
          data-testid={`${testIdPrefix}-value`}
          onClick={() => void revealAndCopy()}
          title="누르면 다시 복사"
          className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-[13.5px] font-extrabold tracking-[0.16em] text-slate-900 transition hover:bg-blue-100"
        >
          {code}
        </button>
      ) : null}
      {notice ? (
        <span
          role="status"
          aria-live="polite"
          data-testid={`${testIdPrefix}-notice`}
          className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700"
        >
          ✓ {notice}
        </span>
      ) : null}
    </div>
  );
}
