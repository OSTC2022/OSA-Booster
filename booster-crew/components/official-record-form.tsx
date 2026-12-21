"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { OFFICIAL_DISTANCES, type OfficialDistanceId } from "@/lib/official-records";

type Props = {
  loggedIn: boolean;
  canRegister: boolean;
  blockReason: string | null;
  crewName: string | null;
  /** 현재 보고 있는 종목 탭을 기본 선택값으로 */
  defaultDistance?: OfficialDistanceId;
};

/** 공식기록 개인 랭킹 등록 폼 — 승인된 소속 크루가 있는 로그인 회원만 사용 */
export function OfficialRecordForm({ loggedIn, canRegister, blockReason, crewName, defaultDistance = "full" }: Props) {
  const router = useRouter();
  const [distance, setDistance] = useState<OfficialDistanceId>(defaultDistance);
  const [time, setTime] = useState("");
  const [raceName, setRaceName] = useState("");
  const [raceDate, setRaceDate] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const timePlaceholder =
    distance === "full" || distance === "half" ? "예: 2:34:56" : "예: 38:12";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/official-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ distance, time, raceName, raceDate: raceDate || null, proofUrl: proofUrl || null }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || json.ok !== true) {
        throw new Error(json.error ?? "공식 기록을 등록하지 못했습니다.");
      }
      setMessage({ type: "ok", text: "공식 기록을 등록했습니다. 랭킹에 반영됩니다." });
      setTime("");
      setRaceName("");
      setRaceDate("");
      setProofUrl("");
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "오류가 발생했습니다." });
    } finally {
      setBusy(false);
    }
  }

  if (!loggedIn) {
    return (
      <section className="panel p-5" data-testid="official-record-blocked">
        <h2 className="text-[15px] font-extrabold text-slate-900">🏅 공식 기록 등록</h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600">
          공식 기록을 등록하려면 먼저 로그인해 주세요. <b className="text-slate-800">승인된 크루에 소속된 회원</b>만
          등록할 수 있습니다.
        </p>
        <Link href="/login?next=/ranking" className="btn-primary mt-3 !px-4 !py-2 !text-[12.5px]">
          로그인하고 기록 등록하기
        </Link>
      </section>
    );
  }

  if (!canRegister) {
    return (
      <section className="panel border-amber-200 p-5" data-testid="official-record-blocked">
        <h2 className="text-[15px] font-extrabold text-slate-900">🏅 공식 기록 등록</h2>
        <p className="mt-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] font-semibold leading-relaxed text-amber-800">
          승인된 크루에 소속된 회원만 공식 기록을 등록할 수 있습니다.
          {blockReason ? <span className="mt-0.5 block font-normal text-amber-700">{blockReason}</span> : null}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/lounge?tab=crews" className="btn-ghost !px-3.5 !py-2 !text-[12px]">
            크루 둘러보기
          </Link>
          <Link href="/home" className="btn-ghost !px-3.5 !py-2 !text-[12px]">
            홈으로
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="panel p-5" data-testid="official-record-form">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-extrabold text-slate-900">🏅 공식 기록 등록</h2>
        {crewName ? (
          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
            {crewName} 크루원으로 등록
          </span>
        ) : null}
      </div>
      <form onSubmit={submit} className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <label className="block text-[11.5px] font-bold text-slate-600">
          종목
          <select
            value={distance}
            onChange={(e) => setDistance(e.target.value as OfficialDistanceId)}
            data-testid="official-record-distance"
            className="field mt-1 !py-2"
          >
            {OFFICIAL_DISTANCES.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label} ({d.name})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[11.5px] font-bold text-slate-600">
          공식 기록 시간
          <input
            value={time}
            onChange={(e) => setTime(e.target.value)}
            placeholder={timePlaceholder}
            inputMode="numeric"
            data-testid="official-record-time"
            className="field mt-1 !py-2 font-mono"
          />
        </label>
        <label className="block text-[11.5px] font-bold text-slate-600 sm:col-span-2">
          대회명
          <input
            value={raceName}
            onChange={(e) => setRaceName(e.target.value)}
            placeholder="예: 2026 서울 국제마라톤"
            data-testid="official-record-race"
            className="field mt-1 !py-2"
          />
        </label>
        <label className="block text-[11.5px] font-bold text-slate-600">
          대회 날짜 (선택)
          <input
            type="date"
            value={raceDate}
            onChange={(e) => setRaceDate(e.target.value)}
            data-testid="official-record-date"
            className="field mt-1 !py-2"
          />
        </label>
        <label className="block text-[11.5px] font-bold text-slate-600">
          기록 증빙 링크 (선택)
          <input
            value={proofUrl}
            onChange={(e) => setProofUrl(e.target.value)}
            placeholder="대회 기록 페이지 URL"
            data-testid="official-record-proof"
            className="field mt-1 !py-2"
          />
        </label>
        <div className="sm:col-span-2">
          {message && (
            <div
              data-testid="official-record-message"
              className={`mb-2 rounded-xl border px-3 py-2 text-[12.5px] font-semibold ${
                message.type === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-red-200 bg-red-50 text-red-600"
              }`}
            >
              {message.text}
            </div>
          )}
          <button
            type="submit"
            disabled={busy}
            data-testid="official-record-submit"
            className="btn-primary w-full !py-2.5 disabled:opacity-60 sm:w-auto sm:!px-6"
          >
            {busy ? "등록 중…" : "공식 기록 등록"}
          </button>
          <span className="ml-2 text-[11px] text-slate-400">공식 마라톤 대회 기록만 등록해 주세요.</span>
        </div>
      </form>
    </section>
  );
}
