"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { CrewModal } from "@/components/crew-modal";
import { compressCoverImage } from "@/components/image-uploader";
import { normalizeCrewCodeInput, validateCustomCrewCode } from "@/lib/crew-code";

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
 * 크루방 히어로 카드 · MY CREW 카드 우측 상단 `⚙` 톱니바퀴 버튼 (크루장·운영진·플랫폼 관리자 전용)
 *  · `↻` 뒤집기 버튼(32×32) 바로 왼쪽에 동일 32×32 미니멀 아이콘으로 나란히 놓인다 (RoomHeroFlip frontActions, gap-2).
 *  · 클릭 시 모달 하나로 크루 코드(표시·복사·변경) · 입장 링크(복사) · 커버 사진(미리보기·업로드/교체·삭제) · 크루 뱃지(전체 보기·관리)를 정리.
 *  · 저장 성공 → 상단 고정 플로팅 토스트(2.2초, CLS 0) + router.refresh() 로 히어로 카드 즉시 반영.
 *  · 기존 API 그대로 재사용: POST /api/crew/settings { crewId, inviteCode } · POST/DELETE /api/crew/cover?crewId=
 */
export function CrewSettingsGear({
  crewId,
  inviteCode,
  inviteLink,
  coverUrl = "",
  testIdPrefix = "room-hero-gear",
}: {
  crewId: string;
  inviteCode: string;
  inviteLink: string;
  coverUrl?: string;
  testIdPrefix?: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef(0);

  const [open, setOpen] = useState(false);
  // 서버 props 를 기본값으로 쓰고, 저장 직후에는 로컬 오버라이드로 히어로·모달에 즉시 반영한다
  const [codeOverride, setCodeOverride] = useState<string | null>(null);
  const [coverOverride, setCoverOverride] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState("");
  const [busy, setBusy] = useState<"code" | "cover" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; seq: number } | null>(null);
  const code = codeOverride ?? inviteCode;
  const cover = coverOverride ?? coverUrl;

  useEffect(
    () => () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  function showToast(text: string) {
    toastSeqRef.current += 1;
    setToast({ text, seq: toastSeqRef.current });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }

  const link = inviteLink
    ? inviteLink.replace(/([?&]code=)[^&#]*/i, `$1${code}`)
    : `https://crewone.co.kr/login?code=${code}`;

  async function copyWithToast(value: string, okText: string) {
    const ok = await copyText(value);
    showToast(ok ? okText : "클립보드 복사가 차단되어 직접 복사해 주세요.");
  }

  async function saveCode() {
    setError(null);
    const result = validateCustomCrewCode(codeInput);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (!result.code) {
      setError("크루 코드는 영문·숫자 6~8자로 입력해 주세요.");
      return;
    }
    if (result.code === code) {
      showToast("현재 크루 코드와 같습니다. 바꾸려면 새 코드를 입력해 주세요.");
      return;
    }
    setBusy("code");
    try {
      const res = await fetch("/api/crew/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crewId, inviteCode: result.code }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "크루 코드를 저장하지 못했습니다.");
      }
      const nextCode = typeof data.inviteCode === "string" && data.inviteCode ? data.inviteCode : result.code;
      setCodeOverride(nextCode);
      setCodeInput("");
      showToast(`크루 코드를 ${nextCode}(으)로 변경했습니다.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "크루 코드를 저장하지 못했습니다.");
    } finally {
      setBusy(null);
    }
  }

  async function uploadCover(file: File) {
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("이미지 파일(jpg·png·webp)만 올릴 수 있어요.");
      return;
    }
    setBusy("cover");
    try {
      const { blob } = await compressCoverImage(file);
      const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
      const form = new FormData();
      form.append("file", new File([blob], `cover.${ext}`, { type: blob.type }));
      const res = await fetch(`/api/crew/cover?crewId=${encodeURIComponent(crewId)}`, { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "커버 사진을 저장하지 못했습니다.");
      }
      if (typeof data.url === "string") setCoverOverride(data.url);
      setOpen(false);
      showToast("커버 사진을 저장했습니다.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "커버 사진을 저장하지 못했습니다.");
    } finally {
      setBusy(null);
    }
  }

  async function removeCover() {
    setError(null);
    setBusy("delete");
    try {
      const res = await fetch(`/api/crew/cover?crewId=${encodeURIComponent(crewId)}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "커버 사진을 삭제하지 못했습니다.");
      }
      setCoverOverride("");
      setOpen(false);
      showToast("커버 사진을 삭제했습니다.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "커버 사진을 삭제하지 못했습니다.");
    } finally {
      setBusy(null);
    }
  }

  // 히어로 카드는 3D 플립(perspective·transform-style)과 overflow-hidden 안이라 fixed 모달이 갇힌다
  // → 모달·토스트는 body 로 포털 렌더링해 뷰포트 기준으로 띄운다
  const overlay = (
    <>
      <CrewModal
        open={open}
        onOpenChange={(next) => {
          if (!next && busy) return;
          setOpen(next);
        }}
        title="⚙ 크루 설정"
        description="크루 코드 · 입장 링크 · 커버 사진 · 크루 뱃지를 여기서 한번에 관리합니다."
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3.5" data-testid={`${testIdPrefix}-modal`}>
          {/* 크루 코드 */}
          <section className="rounded-2xl border border-sky-100 bg-sky-50/50 p-3.5" data-testid={`${testIdPrefix}-code-section`}>
            <div className="text-[11.5px] font-extrabold text-slate-700">🔑 크루 코드</div>
            <div className="mt-2 flex items-center gap-2">
              <span
                data-testid={`${testIdPrefix}-code-value`}
                className="inline-flex min-w-0 flex-1 items-center justify-center rounded-xl border border-blue-200 bg-white px-3 py-2 font-mono text-[16px] font-extrabold tracking-[0.18em] text-slate-900"
              >
                {code}
              </span>
              <button
                type="button"
                data-testid={`${testIdPrefix}-code-copy`}
                onClick={() => void copyWithToast(code, "크루 코드를 복사했습니다.")}
                className="btn-ghost shrink-0 !px-3 !py-2 !text-[12px]"
              >
                복사
              </button>
            </div>
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              <input
                data-testid={`${testIdPrefix}-code-input`}
                aria-label="새 크루 코드"
                value={codeInput}
                maxLength={8}
                placeholder="새 크루 코드 (영문·숫자 6~8자)"
                onChange={(e) => setCodeInput(normalizeCrewCodeInput(e.target.value))}
                className="field min-w-0 flex-1 !py-2 !text-[13px]"
              />
              <button
                type="button"
                data-testid={`${testIdPrefix}-code-save`}
                disabled={busy != null}
                onClick={() => void saveCode()}
                className="btn-primary shrink-0 !px-3.5 !py-2 !text-[12.5px] disabled:opacity-50"
              >
                {busy === "code" ? "변경 중…" : "코드 변경"}
              </button>
            </div>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-500">
              영문·숫자 6~8자. 코드를 바꾸면 입장 링크도 새 코드로 바로 바뀝니다.
            </p>
          </section>

          {/* 입장 링크 */}
          <section className="rounded-2xl border border-sky-100 bg-white p-3.5" data-testid={`${testIdPrefix}-link-section`}>
            <div className="text-[11.5px] font-extrabold text-slate-700">🔗 입장 링크</div>
            <div className="mt-2 flex items-center gap-2">
              <span
                data-testid={`${testIdPrefix}-invite-link`}
                className="min-w-0 flex-1 rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2 text-[11.5px] font-bold break-all text-slate-700"
              >
                {link}
              </span>
              <button
                type="button"
                data-testid={`${testIdPrefix}-invite-copy`}
                onClick={() => void copyWithToast(link, "입장 링크를 복사했습니다.")}
                className="btn-ghost shrink-0 !px-3 !py-2 !text-[12px]"
              >
                복사
              </button>
            </div>
          </section>

          {/* 커버 사진 */}
          <section className="rounded-2xl border border-sky-100 bg-white p-3.5" data-testid={`${testIdPrefix}-cover-section`}>
            <div className="text-[11.5px] font-extrabold text-slate-700">📷 커버 사진</div>
            <div className="mt-2 overflow-hidden rounded-xl border border-sky-100 bg-sky-50/60">
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cover}
                  alt="크루 커버 사진 미리보기"
                  data-testid={`${testIdPrefix}-cover-preview`}
                  className="h-32 w-full object-cover"
                />
              ) : (
                <div
                  data-testid={`${testIdPrefix}-cover-empty`}
                  className="flex h-24 items-center justify-center text-[12px] font-bold text-slate-400"
                >
                  등록된 커버 사진이 없어요
                </div>
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                data-testid={`${testIdPrefix}-cover-upload`}
                disabled={busy != null}
                onClick={() => inputRef.current?.click()}
                className="btn-ghost !px-3 !py-2 !text-[12px] disabled:opacity-50"
              >
                {busy === "cover" ? "저장 중…" : cover ? "📷 커버 사진 교체" : "📷 커버 사진 업로드"}
              </button>
              {cover ? (
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-cover-delete`}
                  disabled={busy != null}
                  onClick={() => void removeCover()}
                  className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-[12px] font-extrabold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                >
                  {busy === "delete" ? "삭제 중…" : "🗑️ 커버 사진 삭제"}
                </button>
              ) : null}
            </div>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              data-testid={`${testIdPrefix}-cover-file`}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void uploadCover(file);
              }}
            />
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-500">
              크루 단체사진을 올리면 히어로 카드 배경과 뒷면에 바로 반영됩니다.
            </p>
          </section>

          {/* 크루 뱃지 — 전체 보기·관리로 바로 이동 */}
          <section className="rounded-2xl border border-sky-100 bg-white p-3.5" data-testid={`${testIdPrefix}-badges-section`}>
            <div className="text-[11.5px] font-extrabold text-slate-700">🎖️ 크루 뱃지</div>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-500">
              크루원 모두가 모은 뱃지를 한눈에 보고 조건·진행 상황을 확인할 수 있어요.
            </p>
            <Link
              href={`/crew?crewId=${encodeURIComponent(crewId)}&tab=badges#badges`}
              prefetch={false}
              data-testid={`${testIdPrefix}-badges-link`}
              onClick={() => setOpen(false)}
              className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-[12px] font-extrabold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-100"
            >
              <span>전체 뱃지 보기 · 관리</span>
              <span aria-hidden="true">→</span>
            </Link>
          </section>

          {error ? (
            <p
              role="alert"
              data-testid={`${testIdPrefix}-error`}
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-[12px] font-semibold text-red-600"
            >
              {error}
            </p>
          ) : null}
        </div>
      </CrewModal>

      {toast ? (
        <div
          className="pointer-events-none fixed inset-x-0 top-20 z-[60] flex justify-center px-4"
          role="status"
          aria-live="polite"
        >
          <div
            key={toast.seq}
            data-testid={`${testIdPrefix}-toast`}
            className="toast-pop max-w-[min(92vw,440px)] rounded-2xl border border-emerald-200 bg-white/95 px-4 py-2.5 text-center text-[13px] font-extrabold text-emerald-700 shadow-[0_12px_32px_-10px_rgba(16,185,129,0.45),0_4px_10px_rgba(15,23,42,0.06)] backdrop-blur"
          >
            {toast.text}
          </div>
        </div>
      ) : null}
    </>
  );

  return (
    <>
      <button
        type="button"
        data-testid={`${testIdPrefix}-button`}
        aria-label="크루 설정 — 크루 코드 · 입장 링크 · 커버 사진"
        aria-haspopup="dialog"
        title="크루 설정 — 크루 코드 · 입장 링크 · 커버 사진"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/80 bg-white/85 text-slate-600 shadow-[0_6px_16px_-10px_rgba(15,23,42,0.55)] backdrop-blur-sm transition hover:border-blue-300 hover:bg-white hover:text-blue-700 active:scale-95"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.1}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>
      {typeof document !== "undefined" ? createPortal(overlay, document.body) : null}
    </>
  );
}
