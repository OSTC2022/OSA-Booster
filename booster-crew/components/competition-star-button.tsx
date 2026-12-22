"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * 메인 크루 변경 이벤트 — 한 페이지 안의 별표 버튼·크루 전환기가 같은 순간에 동기화된다.
 *  · detail.crewId : 이 크루가 새 메인 크루가 됐다 (다른 별은 꺼진다)
 *  · detail.reset  : 변경 실패 — 각자 서버 props 기준 상태로 되돌린다
 */
export const CREW_MAIN_CHANGE_EVENT = "crewhub:main-crew-change";

export type CrewMainChangeDetail = { crewId?: string | null; reset?: boolean };

/**
 * 카드 좌측 상단 모서리 즐겨찾기 별표(★/☆) — 대항전·챌린지 실적이 집계되는 '메인 크루' 1곳을 고른다.
 *  · 메인 크루(isCompetitionCrew=true)  : 채워진 골드 별(★)  — aria-label="대표 크루" / title="대표 크루 (대항전)"
 *  · 비메인 크루(isCompetitionCrew=false): 불 꺼진 빈 별(☆) — 클릭 시 POST /api/crew/competition → 즉시 별 전환(낙관적)
 *    + 상단 고정 플로팅 토스트(toast-pop, 2.2초) "메인 크루를 변경했습니다." + router.refresh()
 *  · 버튼은 우측 상단 ⚙/↻ 와 같은 32×32 원형 화이트 버튼(h-8 w-8 aspect-square rounded-full)
 *  · 카드가 3D 플립·overflow-hidden 안이라 토스트는 body 로 포털 렌더링한다.
 */
export function CompetitionStarButton({
  crewId,
  isCompetitionCrew,
  testIdPrefix = "crew-star",
}: {
  crewId: string;
  isCompetitionCrew: boolean;
  testIdPrefix?: string;
}) {
  const router = useRouter();
  const [main, setMain] = useState(isCompetitionCrew);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err"; seq: number } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef(0);

  // 같은 페이지의 다른 별표(다른 크루 카드·계정 패널)와 즉시 동기화
  useEffect(() => {
    function onMainChange(event: Event) {
      const detail = (event as CustomEvent<CrewMainChangeDetail>).detail;
      if (!detail) return;
      if (detail.reset) {
        setMain(isCompetitionCrew);
        return;
      }
      if (detail.crewId) setMain(detail.crewId === crewId);
    }
    window.addEventListener(CREW_MAIN_CHANGE_EVENT, onMainChange);
    return () => window.removeEventListener(CREW_MAIN_CHANGE_EVENT, onMainChange);
  }, [crewId, isCompetitionCrew]);

  useEffect(
    () => () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  function showToast(text: string, tone: "ok" | "err") {
    toastSeqRef.current += 1;
    setToast({ text, tone, seq: toastSeqRef.current });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }

  async function makeMain() {
    if (busy || main) return;
    setBusy(true);
    // 낙관적 업데이트 — 별이 즉시 켜지고, 다른 크루 별은 바로 꺼진다
    setMain(true);
    window.dispatchEvent(
      new CustomEvent<CrewMainChangeDetail>(CREW_MAIN_CHANGE_EVENT, { detail: { crewId } }),
    );
    try {
      const res = await fetch("/api/crew/competition", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crewId }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || data.ok !== true) {
        throw new Error(data.error || "메인 크루를 변경하지 못했습니다.");
      }
      showToast("메인 크루를 변경했습니다.", "ok");
      router.refresh();
    } catch (e) {
      setMain(isCompetitionCrew);
      window.dispatchEvent(
        new CustomEvent<CrewMainChangeDetail>(CREW_MAIN_CHANGE_EVENT, { detail: { reset: true } }),
      );
      showToast(e instanceof Error ? e.message : "메인 크루를 변경하지 못했습니다.", "err");
    } finally {
      setBusy(false);
    }
  }

  const toastEl = toast ? (
    <div
      className="pointer-events-none fixed inset-x-0 top-20 z-[60] flex justify-center px-4"
      role="status"
      aria-live="polite"
    >
      <div
        key={toast.seq}
        data-testid="crew-star-toast"
        data-toast-tone={toast.tone}
        className={
          toast.tone === "ok"
            ? "toast-pop max-w-[min(92vw,440px)] rounded-2xl border border-emerald-200 bg-white/95 px-4 py-2.5 text-center text-[13px] font-extrabold text-emerald-700 shadow-[0_12px_32px_-10px_rgba(16,185,129,0.45),0_4px_10px_rgba(15,23,42,0.06)] backdrop-blur"
            : "toast-pop max-w-[min(92vw,440px)] rounded-2xl border border-rose-200 bg-white/95 px-4 py-2.5 text-center text-[13px] font-extrabold text-rose-600 shadow-[0_12px_32px_-10px_rgba(244,63,94,0.4),0_4px_10px_rgba(15,23,42,0.06)] backdrop-blur"
        }
      >
        {toast.text}
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        data-testid={`${testIdPrefix}-${crewId}`}
        data-star-state={main ? "on" : "off"}
        aria-label={main ? "대표 크루" : "메인 크루로 설정"}
        aria-pressed={main}
        aria-busy={busy || undefined}
        title={main ? "대표 크루 (대항전)" : "메인 크루로 설정"}
        onClick={() => void makeMain()}
        className={`inline-flex h-8 w-8 shrink-0 aspect-square items-center justify-center rounded-full border shadow-[0_6px_16px_-10px_rgba(15,23,42,0.55)] backdrop-blur-sm transition ${
          main
            ? "cursor-default border-amber-200/90 bg-white/90"
            : "border-white/80 bg-white/85 text-slate-400 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-500 active:scale-95"
        } ${busy ? "opacity-70" : ""}`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0"
          fill={main ? "#f59e0b" : "none"}
          stroke={main ? "#d97706" : "currentColor"}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 2.8l2.9 5.88 6.49.94-4.7 4.58 1.11 6.46L12 17.4l-5.8 3.06 1.11-6.46-4.7-4.58 6.49-.94L12 2.8z" />
        </svg>
      </button>
      {typeof document !== "undefined" && toastEl ? createPortal(toastEl, document.body) : null}
    </>
  );
}
