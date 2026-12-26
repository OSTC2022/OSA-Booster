"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CrewModal } from "@/components/crew-modal";
import { ImageUploader } from "@/components/image-uploader";
import { OFFICIAL_DISTANCES, type OfficialDistanceId } from "@/lib/official-records";

type Props = {
  loggedIn: boolean;
  canRegister: boolean;
  blockReason: string | null;
  crewName: string | null;
  /** 현재 보고 있는 종목 탭을 기본 선택값으로 */
  defaultDistance?: OfficialDistanceId;
  /** 마이 카드(/account)에 등록된 종목별 PB 기록 — [마이 카드 불러오기] 버튼으로 즉시 채움 */
  myCardPb?: Partial<Record<OfficialDistanceId, string | null>>;
  /** 이미 공식 랭킹에 등록한 활성 기록 수 — 팝업 헤더 안내에 표시 */
  recordCount?: number;
  /** 완주 기록증 → 공식랭킹 인증 1탭 연결: 폼을 바로 열고 */
  autoOpen?: boolean;
  /** 미리 채워 둘 값 (대회명·기록 시간·날짜) */
  prefill?: { time?: string; raceName?: string; raceDate?: string } | null;
  /** 비로그인 안내의 로그인 링크 next (프리필 유지) */
  loginNext?: string;
};

/** 공식기록 개인 랭킹 등록 — 상단 [+ 기록 등록] 버튼(crewone:open-official-record)으로 여는 팝업 모달 */
export function OfficialRecordForm({
  loggedIn,
  canRegister,
  blockReason,
  crewName,
  defaultDistance = "full",
  myCardPb,
  recordCount = 0,
  autoOpen = false,
  prefill,
  loginNext,
}: Props) {
  const router = useRouter();
  const [distance, setDistance] = useState<OfficialDistanceId>(defaultDistance);
  // 기본은 항상 닫힘 — 상단 제목 옆 [+ 기록 등록] 버튼(crewone:open-official-record 이벤트)을 눌렀을 때만 팝업으로 열린다
  // ?submit=1 로 넘어오면(완주 기록증 → 공식랭킹 인증) 처음부터 열린 상태
  const [formOpen, setFormOpen] = useState(Boolean(autoOpen));
  const [time, setTime] = useState(prefill?.time ?? "");
  const [raceName, setRaceName] = useState(prefill?.raceName ?? "");
  const [raceDate, setRaceDate] = useState(prefill?.raceDate ?? "");
  const [proofUrl, setProofUrl] = useState("");
  const [proofImages, setProofImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    const open = () => {
      setFormOpen(true);
      setMessage(null);
    };
    window.addEventListener("crewone:open-official-record", open);
    return () => window.removeEventListener("crewone:open-official-record", open);
  }, []);

  const timePlaceholder =
    distance === "full" || distance === "half" ? "예: 2:34:56" : "예: 38:12";
  const distanceMeta = OFFICIAL_DISTANCES.find((d) => d.id === distance) ?? OFFICIAL_DISTANCES[0];

  function loadFromMyCard() {
    const pb = (myCardPb?.[distance] ?? "").trim();
    if (!pb) {
      setMessage({
        type: "err",
        text: "마이 카드에 등록된 해당 종목 기록이 없습니다. 마이 카드(/account)에서 PB를 먼저 입력해 주세요.",
      });
      return;
    }
    setTime(pb);
    setMessage({
      type: "ok",
      text: `마이 카드의 ${distanceMeta.label} PB 기록(${pb})을 불러왔습니다.`,
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!proofUrl.trim() && proofImages.length === 0) {
      setMessage({ type: "err", text: "증빙 링크 또는 대회 기록증 사진 중 하나 이상 첨부해 주세요." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/official-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          distance,
          time,
          raceName,
          raceDate: raceDate || null,
          proofUrl: proofUrl || null,
          proofImageUrl: proofImages[0] ?? null,
        }),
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
      setProofImages([]);
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "오류가 발생했습니다." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <CrewModal
      open={formOpen}
      onOpenChange={(open) => {
        if (!open && busy) return;
        setFormOpen(open);
      }}
      title="🏅 공식 기록 등록"
      description="공식 마라톤 대회 기록을 공식기록 랭킹에 등록합니다."
      maxWidthClass="max-w-lg"
      footer={
        <button
          type="button"
          data-testid="official-record-close-btn"
          className="btn-ghost !px-3.5 !py-2 !text-[12px]"
          disabled={busy}
          onClick={() => setFormOpen(false)}
        >
          닫기
        </button>
      }
    >
      <div data-testid="official-record-modal" className="space-y-2.5">
        {/* 안내·유의사항 — 바깥 화면에 줄줄이 나열하지 않고 팝업 안 상단에 간결하게 */}
        <div
          className="rounded-xl border border-blue-100 bg-blue-50/70 px-3 py-2.5 text-[11.5px] leading-relaxed text-blue-900"
          data-testid="official-record-guide"
        >
          <p className="font-extrabold">📋 등록 전 확인해 주세요</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 font-semibold">
            <li>공식 마라톤 대회 기록만 인정 · 크루 소속 회원만 등록 가능</li>
            <li>허위 기록 적발 시 운영자에 의해 삭제될 수 있어요</li>
            <li>증빙 링크(URL) 또는 대회 기록증 사진 1장 이상 필수</li>
            <li>1~3위는 포디움, 4위부터는 100명 단위 랭킹 리스트로 표시</li>
            <li>나이대·성별은 회원 정보, 지역은 소속 크루 활동 지역 기준</li>
          </ul>
        </div>

        {!loggedIn ? (
          <div data-testid="official-record-blocked" className="space-y-2">
            <p className="text-[12.5px] leading-relaxed text-slate-600">
              공식 기록을 등록하려면 먼저 로그인해 주세요.{" "}
              <b className="text-slate-800">승인된 크루에 소속된 회원</b>만 등록할 수 있습니다.
            </p>
            <Link href={loginNext ?? "/login?next=/ranking"} className="btn-primary inline-flex !px-4 !py-2 !text-[12.5px]">
              로그인하고 기록 등록하기
            </Link>
          </div>
        ) : !canRegister ? (
          <div data-testid="official-record-blocked" className="space-y-2">
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] font-semibold leading-relaxed text-amber-800">
              승인된 크루에 소속된 회원만 공식 기록을 등록할 수 있습니다.
              {blockReason ? <span className="mt-0.5 block font-normal text-amber-700">{blockReason}</span> : null}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href="/lounge?tab=crews" className="btn-ghost !px-3.5 !py-2 !text-[12px]">
                크루 둘러보기
              </Link>
              <Link href="/home" className="btn-ghost !px-3.5 !py-2 !text-[12px]">
                홈으로
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              {crewName ? (
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
                  {crewName} 크루원으로 등록
                </span>
              ) : (
                <span />
              )}
              {recordCount > 0 ? (
                <span className="text-[11px] font-bold text-slate-500">내 공식기록 {recordCount}건 등록됨</span>
              ) : null}
            </div>
            <form onSubmit={submit} className="grid gap-2.5 sm:grid-cols-2" data-testid="official-record-form">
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
              <div className="block text-[11.5px] font-bold text-slate-600">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="official-record-time" className="block">
                    공식 기록 시간
                  </label>
                  <button
                    type="button"
                    data-testid="official-record-load-pb"
                    onClick={loadFromMyCard}
                    className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[10.5px] font-extrabold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-50"
                  >
                    🪪 마이 카드 불러오기
                  </button>
                </div>
                <input
                  id="official-record-time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  placeholder={timePlaceholder}
                  inputMode="numeric"
                  data-testid="official-record-time"
                  className="field mt-1 !py-2 font-mono"
                />
              </div>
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
                기록 증빙 링크 (선택 · URL)
                <input
                  value={proofUrl}
                  onChange={(e) => setProofUrl(e.target.value)}
                  placeholder="대회 기록 페이지 URL"
                  data-testid="official-record-proof"
                  className="field mt-1 !py-2"
                />
              </label>
              <div className="sm:col-span-2" data-testid="official-record-proof-image">
                <div className="mb-1 text-[11.5px] font-bold text-slate-600">
                  대회 기록증 사진 첨부 (선택 · 1장)
                </div>
                <ImageUploader value={proofImages} onChange={setProofImages} max={1} />
                <p className="mt-1 text-[11px] text-slate-400">
                  증빙 링크(URL) 또는 대회 기록증 사진 중 <b className="text-slate-600">하나 이상</b> 첨부해 주세요.
                </p>
              </div>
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
          </>
        )}
      </div>
    </CrewModal>
  );
}
