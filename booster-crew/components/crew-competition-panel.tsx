"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  CompetitionStarButton,
  CREW_MAIN_CHANGE_EVENT,
  type CrewMainChangeDetail,
} from "@/components/competition-star-button";

export type CompetitionCrewItem = {
  id: string;
  name: string;
  color: string;
  role: string;
  isPrimary: boolean;
  isCompetitionCrew: boolean;
};

/** /account 내 크루 패널 — 내 소속 크루 목록 + 메인 크루(★) 선택 */
export function CrewCompetitionPanel({ crews, max = 2 }: { crews: CompetitionCrewItem[]; max?: number }) {
  const roleLabel = (r: string) => (r === "owner" ? "크루장" : r === "manager" ? "운영진" : "크루원");
  const mainFromProps = crews.find((c) => c.isCompetitionCrew)?.id ?? null;
  const [mainId, setMainId] = useState<string | null>(mainFromProps);
  const [prevMainFromProps, setPrevMainFromProps] = useState<string | null>(mainFromProps);
  // 서버 props 가 갱신되면(router.refresh) 그 값을 따른다 — effect 대신 렌더 중 파생 상태 보정
  if (prevMainFromProps !== mainFromProps) {
    setPrevMainFromProps(mainFromProps);
    setMainId(mainFromProps);
  }

  // 별표 버튼의 낙관적 변경을 행 테두리·배경에도 즉시 반영
  useEffect(() => {
    function onMainChange(event: Event) {
      const detail = (event as CustomEvent<CrewMainChangeDetail>).detail;
      if (!detail) return;
      if (detail.reset) {
        setMainId(crews.find((c) => c.isCompetitionCrew)?.id ?? null);
        return;
      }
      if (detail.crewId) setMainId(detail.crewId);
    }
    window.addEventListener(CREW_MAIN_CHANGE_EVENT, onMainChange);
    return () => window.removeEventListener(CREW_MAIN_CHANGE_EVENT, onMainChange);
  }, [crews]);

  return (
    <section className="panel p-4 sm:p-5" data-testid="account-crews-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[14.5px] font-extrabold text-slate-900">🏃 내 크루</h2>
        <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold text-blue-700">
          {crews.length} / {max} 크루
        </span>
      </div>
      <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">
        크루는 최대 2개까지 가입할 수 있어요. 대항전·챌린지 실적(가민·마일리지 기록)은{" "}
        <b className="text-slate-700">★ 별표가 켜진 메인 크루 1곳</b>에만 집계돼요.
      </p>
      {crews.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-sky-200 bg-sky-50/40 px-3 py-4 text-center text-[12px] text-slate-500">
          아직 가입한 크루가 없어요.
        </p>
      ) : (
        <ul className="mt-3 space-y-2" data-testid="account-crews-list">
          {crews.map((c) => {
            const isMain = mainId ? c.id === mainId : c.isCompetitionCrew;
            return (
              <li
                key={c.id}
                data-testid={`account-crew-row-${c.id}`}
                data-competition={isMain ? "true" : "false"}
                className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 ${
                  isMain ? "border-amber-200 bg-amber-50/50" : "border-sky-100 bg-sky-50/40"
                }`}
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-extrabold text-slate-900">{c.name}</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-bold text-slate-600 ring-1 ring-sky-100">
                  {roleLabel(c.role)}
                </span>
                <CompetitionStarButton crewId={c.id} isCompetitionCrew={isMain} testIdPrefix="account-crew-star" />
                <Link
                  href={`/crews/${c.id}/room`}
                  data-testid={`account-crew-room-link-${c.id}`}
                  className="text-[11.5px] font-extrabold text-blue-700 hover:underline"
                >
                  크루방 →
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
