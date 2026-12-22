"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { MyJoinApplicationItem } from "@/lib/join-requests";

function statusMeta(status: string): { label: string; cls: string } {
  if (status === "pending") return { label: "⏳ 승인 대기", cls: "bg-amber-50 text-amber-700 border-amber-200" };
  if (status === "approved") return { label: "✅ 승인됨", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  return { label: "❌ 거절됨", cls: "bg-rose-50 text-rose-600 border-rose-200" };
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${g("year")}.${g("month")}.${g("day")}`;
}

export function MyJoinApplications({
  items,
  canApply = true,
  showApplyForm = true,
  applyLimitReached = false,
}: {
  items: MyJoinApplicationItem[];
  canApply?: boolean;
  showApplyForm?: boolean;
  /** 승인+대기 합계 2개 크루로 꽉 참 — 추가 신청 폼 대신 안내 */
  applyLimitReached?: boolean;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function post(body: Record<string, unknown>, key: string) {
    setBusy(key);
    setMsg(null);
    try {
      const res = await fetch("/api/crew/join-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "요청을 처리하지 못했습니다.");
      }
      if (data.loggedOut) {
        router.push("/login?reset=1");
        router.refresh();
        return;
      }
      router.refresh();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "요청을 처리하지 못했습니다." });
    } finally {
      setBusy(null);
    }
  }

  async function cancel(item: MyJoinApplicationItem) {
    await post(
      { action: item.kind === "member" ? "cancel-signup" : "cancel", id: item.id },
      `cancel-${item.id}`,
    );
  }

  async function applyByCode(e: React.FormEvent) {
    e.preventDefault();
    const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!clean) {
      setMsg({ type: "err", text: "크루 코드를 입력해 주세요." });
      return;
    }
    setBusy("apply");
    setMsg(null);
    try {
      const res = await fetch("/api/crew/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: clean }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "가입 신청을 보내지 못했습니다.");
      }
      const crew = data.crew as { name?: string } | undefined;
      setMsg({ type: "ok", text: `${crew?.name ?? "크루"}에 가입 신청을 보냈어요! 크루장·운영진 승인을 기다려 주세요.` });
      setCode("");
      router.refresh();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "가입 신청을 보내지 못했습니다." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="panel p-4 sm:p-5" data-testid="my-join-applications">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[14.5px] font-extrabold text-slate-900">📮 내 가입 신청 현황</h2>
        <span className="text-[11px] text-slate-400">승인되면 크루방·훈련표를 바로 이용할 수 있어요</span>
      </div>

      {items.length === 0 ? (
        <p className="mt-2 text-[12.5px] text-slate-500">아직 가입 신청한 크루가 없어요.</p>
      ) : (
        <ul className="mt-2.5 space-y-2">
          {items.map((it) => {
            const st = statusMeta(it.status);
            return (
              <li
                key={`${it.kind}-${it.id}`}
                data-testid={`join-app-row-${it.id}`}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-100 bg-sky-50/40 px-3 py-2.5"
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: it.crewColor }} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-extrabold text-slate-900">{it.crewName}</span>
                <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${st.cls}`}>{st.label}</span>
                <span className="text-[11px] text-slate-400">신청일 {fmtDate(it.createdAt)}</span>
                {it.status === "pending" ? (
                  <button
                    type="button"
                    data-testid={`join-cancel-${it.id}`}
                    disabled={busy === `cancel-${it.id}`}
                    onClick={() => void cancel(it)}
                    className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:border-rose-200 hover:text-rose-600"
                  >
                    {busy === `cancel-${it.id}` ? "취소 중…" : "신청 취소"}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {showApplyForm ? (
        applyLimitReached ? (
          <p
            data-testid="apply-limit-reached"
            className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12px] font-bold text-amber-800"
          >
            크루는 최대 2개까지 가입할 수 있어요. 다른 크루에 가입하려면 먼저 한 크루를 나가 주세요.
          </p>
        ) : canApply ? (
          <form onSubmit={applyByCode} className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              data-testid="apply-code-input"
              className="field font-mono uppercase tracking-[0.12em]"
              placeholder="받은 크루 코드를 입력해 가입 신청"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
              aria-label="크루 코드로 가입 신청"
            />
            <button type="submit" data-testid="apply-code-btn" disabled={busy === "apply"} className="btn-primary shrink-0 !py-2.5 !text-[12.5px]">
              {busy === "apply" ? "신청 중…" : "가입 신청"}
            </button>
          </form>
        ) : (
          <p className="mt-3 text-[12px] text-slate-500">현재 가입 승인이 끝난 뒤에 다른 크루에 신청할 수 있어요.</p>
        )
      ) : null}

      {msg ? (
        <p className={`mt-2 text-[12px] font-semibold ${msg.type === "ok" ? "text-emerald-700" : "text-rose-600"}`} data-testid="apply-message">
          {msg.text}
        </p>
      ) : null}
    </section>
  );
}
