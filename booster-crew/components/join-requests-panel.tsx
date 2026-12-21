"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { PendingJoinItem } from "@/lib/join-requests";

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${g("year")}.${g("month")}.${g("day")}`;
}

export function JoinRequestsPanel({ requests }: { requests: PendingJoinItem[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function decide(item: PendingJoinItem, action: "approve" | "reject") {
    setBusy(`${action}-${item.id}`);
    setMsg(null);
    try {
      const res = await fetch("/api/crew/join-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, kind: item.kind, id: item.id }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "처리하지 못했습니다.");
      }
      setMsg({
        type: "ok",
        text:
          action === "approve"
            ? `${item.name} 님의 가입을 승인했습니다.${data.autoApprovedCrew ? " 크루 개설도 정식 승인되었어요!" : ""}`
            : `${item.name} 님의 가입을 거절했습니다.`,
      });
      router.refresh();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "처리하지 못했습니다." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section id="join-requests" className="panel p-5" data-testid="join-requests-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-extrabold text-slate-900">
          📥 가입 신청 관리{" "}
          <span className="ml-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-700" data-testid="join-requests-count">
            대기 {requests.length}명
          </span>
        </h2>
        <span className="text-[11px] text-slate-400">크루장·운영진이 승인해야 정식 크루원이 됩니다</span>
      </div>

      {requests.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-sky-200 bg-sky-50/40 px-3 py-4 text-center text-[12.5px] text-slate-500">
          지금 대기 중인 가입 신청이 없어요.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {requests.map((req) => {
            const key = `${req.kind}-${req.id}`;
            const pbParts = [
              req.pb5k ? `5K ${req.pb5k}` : null,
              req.pb10k ? `10K ${req.pb10k}` : null,
              req.pbHalf ? `하프 ${req.pbHalf}` : null,
              req.pbFull ? `풀 ${req.pbFull}` : null,
            ].filter(Boolean);
            return (
              <li
                key={key}
                data-testid={`join-request-row-${key}`}
                className="flex flex-col gap-2 rounded-xl border border-sky-100 bg-sky-50/40 px-3.5 py-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13.5px] font-extrabold text-slate-900">{req.name}</span>
                    <span className="rounded-full border border-sky-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-500">
                      {req.kind === "member" ? "코드로 가입 신청" : req.fromCrewName ? `${req.fromCrewName} → 이동 신청` : "크루 이동 신청"}
                    </span>
                    <span className="text-[11px] text-slate-400">신청일 {fmtDate(req.createdAt)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-slate-500">
                    {req.phone ? <span>📞 {req.phone}</span> : null}
                    {req.username ? <span>아이디 {req.username}</span> : null}
                    {pbParts.length > 0 ? (
                      <span className="font-semibold text-slate-700">🏅 {pbParts.join(" · ")}</span>
                    ) : (
                      <span className="text-slate-400">PB 미입력</span>
                    )}
                  </div>
                  {req.message ? <p className="mt-1 text-[11.5px] text-slate-600">“{req.message}”</p> : null}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    data-testid={`join-approve-${key}`}
                    disabled={busy !== null}
                    onClick={() => void decide(req, "approve")}
                    className="btn-primary !px-3.5 !py-2 !text-[12px]"
                  >
                    {busy === `approve-${req.id}` ? "처리 중…" : "승인"}
                  </button>
                  <button
                    type="button"
                    data-testid={`join-reject-${key}`}
                    disabled={busy !== null}
                    onClick={() => void decide(req, "reject")}
                    className="rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-[12px] font-bold text-slate-600 transition hover:border-rose-200 hover:text-rose-600 disabled:opacity-50"
                  >
                    {busy === `reject-${req.id}` ? "처리 중…" : "거절"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {msg ? (
        <p
          data-testid="join-requests-message"
          className={`mt-2.5 text-[12.5px] font-semibold ${msg.type === "ok" ? "text-emerald-700" : "text-rose-600"}`}
        >
          {msg.text}
        </p>
      ) : null}
    </section>
  );
}
