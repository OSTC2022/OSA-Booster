"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { IconArrowRight, IconX } from "@/components/crewhub-icons";
import { REGION_FILTERS, type RegionFilter } from "@/lib/card-styles";
import { formatKm } from "@/lib/format";
import type { CrewDirectoryData, CrewDirectoryEntry } from "@/lib/crew-directory";

type SortKey = "score" | "members" | "km";

const SORT_OPTIONS: { id: SortKey; label: string }[] = [
  { id: "score", label: "활성 점수순" },
  { id: "members", label: "규모(인원)순" },
  { id: "km", label: "최근 거리순" },
];

function sortEntries(entries: CrewDirectoryEntry[], sort: SortKey): CrewDirectoryEntry[] {
  return [...entries].sort((a, b) => {
    if (sort === "members") {
      return b.memberCount - a.memberCount || b.score - a.score || a.name.localeCompare(b.name);
    }
    if (sort === "km") return b.recentKm - a.recentKm || b.score - a.score || a.name.localeCompare(b.name);
    return b.score - a.score || b.memberCount - a.memberCount || a.name.localeCompare(b.name);
  });
}

function ScoreBadge({ score }: { score: number }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-extrabold text-blue-700">
      ⚡ 활성 {score}
    </span>
  );
}

export function CrewDirectory({ data }: { data: CrewDirectoryData }) {
  const [region, setRegion] = useState<RegionFilter>("전체");
  const [sort, setSort] = useState<SortKey>("score");
  const [selected, setSelected] = useState<CrewDirectoryEntry | null>(null);

  const counts = new Map<string, number>();
  for (const e of data.entries) counts.set(e.region, (counts.get(e.region) ?? 0) + 1);

  const filtered = sortEntries(
    data.entries.filter((e) => region === "전체" || e.region === region),
    sort,
  );

  return (
    <section id="crews" className="panel relative overflow-hidden p-5 sm:p-6">
      <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-blue-50 blur-3xl" />
      <div className="relative flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold">
            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-600">CREW DIRECTORY</span>
          </div>
          <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            🏟️ 지역별 인기 크루
          </h2>
          <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-slate-700">
            크루 규모(인원) + 최근 {data.windowDays}일 러닝 기록·거리 + 크루방·광장 게시글 + 정기런 참석을{" "}
            <b className="text-slate-900">활성 점수</b>로 환산해 지역별 상위 크루를 보여 드립니다. 카드를 누르면
            크루 소개가 열립니다.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <label htmlFor="crew-sort" className="text-[11px] font-bold text-slate-500">
            정렬
          </label>
          <select
            id="crew-sort"
            className="field !w-36 !py-1.5 !text-[12px]"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 지역 필터 칩 */}
      <div className="relative mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="지역 선택">
        {REGION_FILTERS.map((r) => {
          const active = region === r;
          const count = r === "전체" ? data.entries.length : (counts.get(r) ?? 0);
          return (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRegion(r)}
              className={`rounded-xl border px-3 py-1.5 text-[12px] font-bold transition-colors ${
                active
                  ? "border-blue-500 bg-blue-50 text-blue-700"
                  : "border-sky-100 bg-sky-50 text-slate-700 hover:border-sky-300"
              }`}
            >
              {r}
              <span className={`ml-1 text-[10.5px] ${active ? "text-blue-700" : "text-slate-500"}`}>{count}</span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="relative mt-5 rounded-2xl border border-dashed border-sky-200 p-8 text-center">
          <p className="text-[14px] font-bold text-slate-900">
            {region === "전체" ? "아직 등록된 크루가 없습니다." : `${region} 지역의 크루가 아직 없습니다.`}
          </p>
          <p className="mt-1 text-[12px] text-slate-500">
            새 크루는 14일 무료 체험으로 시작할 수 있어요.{" "}
            <Link href="/login?tab=create" className="font-bold text-blue-600 hover:underline">
              새 크루 개설하기 →
            </Link>
          </p>
        </div>
      ) : (
        <div className="relative mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((e, i) => (
            <button
              key={e.id}
              type="button"
              onClick={() => setSelected(e)}
              className={`crew-card ${e.borderClass} group relative overflow-hidden p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-22px_rgba(37,99,235,0.4)]`}
            >
              <span className="absolute inset-x-0 top-0 h-1" style={{ background: e.color }} />
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-100 text-[10.5px] text-slate-900">
                    {i + 1}
                  </span>
                  <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] text-slate-800">
                    📍 {e.region}
                  </span>
                </span>
                <ScoreBadge score={e.score} />
              </div>
              <div className={`mt-2.5 truncate text-[17px] font-extrabold text-slate-900 group-hover:text-blue-600 ${e.fontClass}`}>
                {e.name}
              </div>
              <div className="mt-0.5 line-clamp-1 text-[12px] text-slate-500">
                {e.tagline ?? "러닝 크루"}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-sky-100 pt-3 text-[11.5px] text-slate-500">
                <span>
                  크루원 <b className="text-slate-800">{e.memberCount}명</b>
                </span>
                <span>
                  최근 {data.windowDays}일 <b className="text-slate-800">{formatKm(e.recentKm)}km</b>
                </span>
                {e.seasonTotalKm !== null && (
                  <span>
                    이번 시즌 <b className="text-blue-600">{formatKm(e.seasonTotalKm)}km</b>
                  </span>
                )}
                <IconArrowRight className="ml-auto h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <CrewIntroModal
          entry={selected}
          seasonName={data.seasonName}
          seasonCrewCount={data.seasonCrewCount}
          windowDays={data.windowDays}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}

export function CrewIntroModal({
  entry,
  seasonName,
  seasonCrewCount,
  windowDays,
  onClose,
}: {
  entry: CrewDirectoryEntry;
  seasonName: string | null;
  seasonCrewCount: number;
  windowDays: number;
  onClose: () => void;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crew-intro-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-pop relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white shadow-[0_30px_80px_-30px_rgba(37,99,235,0.45)]">
        <button
          type="button"
          aria-label="닫기"
          onClick={onClose}
          className="absolute top-3.5 right-3.5 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-600 shadow-sm transition hover:bg-white hover:text-slate-900"
        >
          <IconX className="h-4.5 w-4.5" />
        </button>

        <div className={`crew-card ${entry.borderClass} overflow-hidden !rounded-3xl`}>
          <div
            className="relative px-5 pt-5 pb-5 sm:px-6"
            style={{ background: `linear-gradient(135deg, ${entry.color}40 0%, transparent 62%)` }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-slate-800">
                📍 {entry.region}
              </span>
              <ScoreBadge score={entry.score} />
              {entry.seasonRank !== null && (
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-700">
                  이번 시즌 {entry.seasonRank}위
                </span>
              )}
            </div>
            <h2
              id="crew-intro-title"
              className={`mt-3 pr-8 text-[24px] leading-tight font-extrabold tracking-tight text-slate-900 ${entry.fontClass}`}
            >
              {entry.name}
            </h2>
            <p className="mt-1 text-[13px] font-semibold text-slate-700">
              {entry.tagline ?? "러닝 크루"}
            </p>
            <p className={`mt-3 text-[13.5px] leading-[1.8] whitespace-pre-line text-slate-800 ${entry.fontClass}`}>
              {entry.description ?? "아직 크루 소개글이 등록되지 않았습니다. 크루 페이지에서 더 많은 정보를 확인해 보세요."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-sky-100 p-4 sm:p-5">
            <div className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2.5">
              <div className="text-[10px] font-bold text-slate-500">정기런 안내</div>
              <div className="mt-0.5 text-[12.5px] font-bold text-slate-900">
                {entry.regularRunInfo ?? "미등록"}
              </div>
            </div>
            <div className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2.5">
              <div className="text-[10px] font-bold text-slate-500">크루 규모</div>
              <div className="mt-0.5 text-[12.5px] font-bold text-slate-900">크루원 {entry.memberCount}명</div>
            </div>
            <div className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2.5">
              <div className="text-[10px] font-bold text-slate-500">최근 {windowDays}일 활동</div>
              <div className="mt-0.5 text-[12.5px] font-bold text-slate-900">
                러닝 {entry.recentRunCount}회 · {formatKm(entry.recentKm)}km
              </div>
            </div>
            <div className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2.5">
              <div className="text-[10px] font-bold text-slate-500">게시글 · 정기런 참석</div>
              <div className="mt-0.5 text-[12.5px] font-bold text-slate-900">
                글 {entry.recentPostCount}개 · 참석 {entry.recentRsvpCount}건
              </div>
            </div>
            {entry.seasonTotalKm !== null && (
              <div className="col-span-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
                <div className="text-[10px] font-bold text-blue-600">
                  {seasonName ?? "이번 시즌"} · 참전 {seasonCrewCount}개 크루
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 text-[12.5px] font-bold text-slate-900">
                  <span>
                    총 누적 <b className="text-blue-600">{formatKm(entry.seasonTotalKm)}km</b>
                  </span>
                  <span>1인 평균 {formatKm(entry.seasonAvgPerMemberKm ?? 0)}km</span>
                  {entry.seasonRank !== null && <span>{entry.seasonRank}위</span>}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-sky-100 px-4 py-3.5 text-[11.5px] text-slate-500 sm:px-5">
            <span className="font-bold text-slate-700">활성 점수 {entry.score}점</span> · 규모 +{entry.breakdown.members} ·
            러닝 +{entry.breakdown.runs} · 거리 +{entry.breakdown.km} · 게시글 +{entry.breakdown.posts} · 참석 +
            {entry.breakdown.rsvps}
          </div>

          <div className="border-t border-sky-100 px-4 py-4 sm:px-5">
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-[12px] leading-relaxed text-slate-700">
              <b className="text-blue-700">입단 안내</b> — 크루장에게 <b className="text-slate-900">크루 코드</b>를 받아
              입장하세요. 크루 코드를 입력하고 이름·전화번호만 넣으면 이 크루의 크루방으로 바로 들어갑니다.
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/login" className="btn-primary flex-1 !py-2.5 !text-[13px]">
                크루 코드 입력하고 입장
              </Link>
              <Link href={`/crews/${entry.id}`} className="btn-ghost flex-1 !py-2.5 !text-[13px]">
                크루 페이지 보기 →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
