"use client";

import Link from "next/link";
import { useState } from "react";

import { CrewIntroModal } from "@/components/crew-directory";
import { IconArrowRight } from "@/components/crewhub-icons";
import type { CrewDirectoryEntry } from "@/lib/crew-directory";

/** 메인 홈 하단 — 내 크루를 뺀 다른 크루들 카드 그리드 (지역 필터 칩 + 소개 모달) */
export function HomeCrewDirectory({
  entries,
  myCrewId,
  seasonName,
  seasonCrewCount,
  windowDays,
  isCrewAdmin,
}: {
  entries: CrewDirectoryEntry[];
  myCrewId: string;
  seasonName: string | null;
  seasonCrewCount: number;
  windowDays: number;
  isCrewAdmin: boolean;
}) {
  const [region, setRegion] = useState<string>("전체");
  const [selected, setSelected] = useState<CrewDirectoryEntry | null>(null);

  const others = entries.filter((e) => e.id !== myCrewId);
  const regions: { name: string; count: number }[] = [];
  for (const e of others) {
    const found = regions.find((r) => r.name === e.region);
    if (found) found.count += 1;
    else regions.push({ name: e.region, count: 1 });
  }
  const filtered = region === "전체" ? others : others.filter((e) => e.region === region);

  if (others.length === 0) {
    return (
      <div className="mt-4 rounded-2xl border border-dashed border-sky-200 bg-white/70 px-5 py-9 text-center">
        <p className="text-[14px] font-bold text-slate-800">아직 함께하는 다른 크루가 없어요</p>
        <p className="mt-1 text-[12.5px] text-slate-500">
          크루 코드를 공유해 동료 크루를 초대하면 이곳에 함께 표시됩니다.
        </p>
        <Link
          href={isCrewAdmin ? "/crew" : "/lounge?tab=crews"}
          className="mt-4 inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-white px-4 py-2 text-[12.5px] font-bold text-blue-700 transition hover:bg-blue-50"
        >
          {isCrewAdmin ? "내 크루 초대 코드 확인" : "광장에서 둘러보기"} <IconArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="지역 선택">
        {[{ name: "전체", count: others.length }, ...regions].map((r) => {
          const active = region === r.name;
          return (
            <button
              key={r.name}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRegion(r.name)}
              className={`rounded-full border px-3 py-1.5 text-[12px] font-bold transition-colors ${
                active
                  ? "border-blue-500 bg-blue-600 text-white"
                  : "border-sky-100 bg-white text-slate-600 hover:border-sky-300"
              }`}
            >
              {r.name}
              <span className={`ml-1 text-[10.5px] ${active ? "text-blue-100" : "text-slate-400"}`}>{r.count}</span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-sky-200 bg-white/70 px-5 py-8 text-center text-[13px] text-slate-500">
          {region} 지역의 크루가 아직 없어요.
        </div>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => setSelected(e)}
              className={`crew-card ${e.borderClass} group relative overflow-hidden p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-22px_rgba(37,99,235,0.4)]`}
            >
              <span className="absolute inset-x-0 top-0 h-1" style={{ background: e.color }} />
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                <span className="rounded-full bg-sky-50 px-2 py-0.5 text-slate-700">📍 {e.regionCity ?? e.region}</span>
                <span>크루원 {e.memberCount}명</span>
              </div>
              <div
                className={`mt-2 truncate text-[17px] font-extrabold text-slate-900 group-hover:text-blue-600 ${e.fontClass}`}
              >
                {e.name}
              </div>
              <p className="mt-0.5 line-clamp-1 text-[12.5px] text-slate-500">{e.tagline ?? "러닝 크루"}</p>
              <div className="mt-3 flex items-center justify-end border-t border-sky-100 pt-2.5 text-[11.5px] font-bold text-blue-600">
                크루 소개 보기
                <IconArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <CrewIntroModal
          entry={selected}
          seasonName={seasonName}
          seasonCrewCount={seasonCrewCount}
          windowDays={windowDays}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
