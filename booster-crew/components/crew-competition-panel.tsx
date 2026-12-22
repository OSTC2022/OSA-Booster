"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * [대항전 대표로 변경] 버튼 — 한 회원당 대항전·챌린지 실적이 집계되는 대표 크루는 딱 1개.
 * 변경 시 이전 크루는 자동 해제되고 가민·마일리지 기록도 새 대표 크루로만 적재된다.
 */
export function SetCompetitionCrewButton({
  crewId,
  testIdPrefix = "set-competition",
  label = "🏆 대항전 대표로 변경",
  className,
}: {
  crewId: string;
  testIdPrefix?: string;
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function setCompetition() {
    if (busy) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await fetch("/api/crew/competition", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crewId }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || data.ok !== true) {
        throw new Error(data.error || "대항전 대표 크루를 변경하지 못했습니다.");
      }
      setMsg("대항전 대표 크루로 설정했어요.");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "대항전 대표 크루를 변경하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <button
        type="button"
        data-testid={`${testIdPrefix}-${crewId}`}
        disabled={busy}
        onClick={() => void setCompetition()}
        title="이 크루를 대항전·챌린지 실적 집계 대표 크루로 선택"
        className={
          className ??
          "inline-flex h-[26px] items-center rounded-lg border border-amber-200 bg-amber-50 px-2 text-[10.5px] font-extrabold leading-none text-amber-800 transition hover:border-amber-300 hover:bg-amber-100 disabled:opacity-50"
        }
      >
        {busy ? "변경 중…" : label}
      </button>
      {msg ? (
        <span role="status" data-testid={`${testIdPrefix}-done-${crewId}`} className="text-[10px] font-bold text-emerald-700">
          {msg}
        </span>
      ) : null}
      {err ? (
        <span role="alert" className="text-[10px] font-bold text-rose-600">
          {err}
        </span>
      ) : null}
    </span>
  );
}

export type CompetitionCrewItem = {
  id: string;
  name: string;
  color: string;
  role: string;
  isPrimary: boolean;
  isCompetitionCrew: boolean;
};

/** /account 내 크루 패널 — 내 소속 크루 목록 + 대항전 대표 크루 선택 */
export function CrewCompetitionPanel({ crews, max = 2 }: { crews: CompetitionCrewItem[]; max?: number }) {
  const roleLabel = (r: string) => (r === "owner" ? "크루장" : r === "manager" ? "운영진" : "크루원");
  return (
    <section className="panel p-4 sm:p-5" data-testid="account-crews-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[14.5px] font-extrabold text-slate-900">🏃 내 크루 · 대항전 대표 크루</h2>
        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold text-blue-700">
          {crews.length} / {max} 크루
        </span>
      </div>
      <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">
        크루는 최대 2개까지 가입할 수 있어요. 대항전·챌린지 실적(가민·마일리지 기록)은 선택한{" "}
        <b className="text-slate-700">대항전 대표 크루 1곳</b>에만 집계돼요.
      </p>
      {crews.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-sky-200 bg-sky-50/40 px-3 py-4 text-center text-[12px] text-slate-500">
          아직 가입한 크루가 없어요.
        </p>
      ) : (
        <ul className="mt-3 space-y-2" data-testid="account-crews-list">
          {crews.map((c) => (
            <li
              key={c.id}
              data-testid={`account-crew-row-${c.id}`}
              data-competition={c.isCompetitionCrew ? "true" : "false"}
              className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 ${
                c.isCompetitionCrew ? "border-amber-200 bg-amber-50/50" : "border-sky-100 bg-sky-50/40"
              }`}
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-[13px] font-extrabold text-slate-900">{c.name}</span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-bold text-slate-600 ring-1 ring-sky-100">
                {roleLabel(c.role)}
              </span>
              {c.isCompetitionCrew ? (
                <span
                  data-testid={`account-crew-comp-badge-${c.id}`}
                  className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-extrabold text-amber-800 ring-1 ring-amber-300"
                >
                  🏆 대항전 대표
                </span>
              ) : (
                <SetCompetitionCrewButton crewId={c.id} testIdPrefix="account-set-competition" />
              )}
              <Link
                href={`/crews/${c.id}/room`}
                data-testid={`account-crew-room-link-${c.id}`}
                className="text-[11.5px] font-extrabold text-blue-700 hover:underline"
              >
                크루방 →
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
