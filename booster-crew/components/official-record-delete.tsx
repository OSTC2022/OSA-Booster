"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** 공식기록 랭킹 표의 운영자 [삭제] 버튼 — 사유 입력 후 즉시 삭제(이력 보존) */
export function OfficialRecordDelete({ recordId, memberName }: { recordId: string; memberName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    if (busy) return;
    const reason = window.prompt(
      `${memberName} 님의 공식 기록을 삭제합니다.\n삭제 사유를 입력해 주세요 (예: 허위 기록 / 대회 확인 불가)`,
      "",
    );
    if (reason === null) return;
    if (reason.trim().length < 2) {
      window.alert("삭제 사유를 2자 이상 입력해 주세요.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/official-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: recordId, reason: reason.trim() }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || json.ok !== true) {
        window.alert(json.error ?? "삭제하지 못했습니다.");
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      data-testid={`ranking-delete-${recordId}`}
      className="rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
    >
      {busy ? "…" : "삭제"}
    </button>
  );
}
