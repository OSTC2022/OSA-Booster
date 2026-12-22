"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { addDaysToDateKey } from "@/lib/kst";
import { toKstLocalInput } from "@/lib/season";

export type SeasonEditTarget = {
  id: string;
  name: string;
  startsAt: string | null;
  endsAt: string | null;
  startDate: string;
  endDate: string;
  status: string;
  phase?: string | null;
};

/**
 * 있던(종료 포함) 대항전 시즌 수정 모달 — 시즌명 · 시작 일시 · 종료 일시 · 상태(진행 중/종료)
 *  · 저장: PATCH /api/admin/seasons/[id] (플랫폼 관리자 전용) → 성공 시 onSaved
 *  · body 포털(z-[90]) + CrewModal 스타일 — 운영자 사이드바(z-[80]) 위에 뜬다
 */
export function SeasonEditModal({
  season,
  onClose,
  onSaved,
}: {
  season: SeasonEditTarget | null;
  onClose: () => void;
  onSaved: (next: { id: string; name: string; status: string }) => void;
}) {
  const [name, setName] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [status, setStatus] = useState<"active" | "ended">("ended");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!season) return;
    setName(season.name);
    setStartsAt(
      toKstLocalInput(season.startsAt) || (season.startDate ? `${season.startDate}T00:00` : ""),
    );
    setEndsAt(
      toKstLocalInput(season.endsAt) ||
        (season.endDate ? `${addDaysToDateKey(season.endDate, 1)}T00:00` : ""),
    );
    setStatus(season.phase === "ended" || season.status === "ended" ? "ended" : "active");
    setError(null);
    setBusy(false);
  }, [season]);

  useEffect(() => {
    if (!season) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [season, busy, onClose]);

  if (!season || typeof document === "undefined") return null;

  async function save() {
    if (!season || busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/seasons/${encodeURIComponent(season.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, startsAt, endsAt, status }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || json.ok !== true) {
        throw new Error(json.error ?? "시즌을 수정하지 못했습니다.");
      }
      onSaved({ id: season.id, name: name.trim(), status });
    } catch (err) {
      setError(err instanceof Error ? err.message : "시즌을 수정하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-900/45 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="season-edit-title"
      data-testid="season-edit-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="panel relative max-h-[88vh] w-full max-w-md overflow-y-auto p-5 shadow-[0_24px_60px_-20px_rgba(37,99,235,0.45)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="season-edit-title" className="text-[16px] leading-snug font-extrabold text-slate-900">
              🏆 대항전 시즌 수정
            </h3>
            <p className="mt-1 text-[12px] text-slate-500">{season.name}</p>
          </div>
          <button
            type="button"
            aria-label="닫기"
            data-testid="season-edit-close"
            disabled={busy}
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-100 bg-white text-[14px] font-bold text-slate-500 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-blue-700 disabled:opacity-40"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="season-edit-name" className="mb-1 block text-[12px] font-bold text-slate-700">
              시즌 이름
            </label>
            <input
              id="season-edit-name"
              data-testid="season-edit-name"
              className="field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="예) 2026 크루대항전 · 12월 시즌"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="season-edit-start" className="mb-1 block text-[12px] font-bold text-slate-700">
                시작 일시 (한국 시간)
              </label>
              <input
                id="season-edit-start"
                data-testid="season-edit-start"
                type="datetime-local"
                step={60}
                className="field"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="season-edit-end" className="mb-1 block text-[12px] font-bold text-slate-700">
                종료 일시 (한국 시간)
              </label>
              <input
                id="season-edit-end"
                data-testid="season-edit-end"
                type="datetime-local"
                step={60}
                className="field"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label htmlFor="season-edit-status" className="mb-1 block text-[12px] font-bold text-slate-700">
              상태
            </label>
            <select
              id="season-edit-status"
              data-testid="season-edit-status"
              className="field"
              value={status}
              onChange={(e) => setStatus(e.target.value === "active" ? "active" : "ended")}
            >
              <option value="active">진행 중 (active) — 기간 안이면 지금부터 집계</option>
              <option value="ended">종료 (ended) — 결과 확정·집계 중지</option>
            </select>
            <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
              종료로 바꾸면 이후 기록은 집계되지 않습니다. 진행 중으로 되돌리려면 시작·종료 일시가 지금 시각을 포함하도록
              함께 조정해 주세요.
            </p>
          </div>

          {error ? (
            <p
              role="alert"
              data-testid="season-edit-error"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-[12px] font-semibold text-red-600"
            >
              {error}
            </p>
          ) : null}
        </div>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            data-testid="season-edit-cancel"
            disabled={busy}
            onClick={onClose}
            className="btn-ghost !px-3.5 !py-2 !text-[12px] disabled:opacity-50"
          >
            취소
          </button>
          <button
            type="button"
            data-testid="season-edit-save"
            disabled={busy || name.trim().length < 2}
            onClick={() => void save()}
            className="btn-primary !h-9 !px-4 !py-0 !text-[12px] disabled:opacity-50"
          >
            {busy ? "저장 중…" : "수정 저장"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
