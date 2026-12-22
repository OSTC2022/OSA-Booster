"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { CrewAvatar } from "@/components/crew-avatar";
import { CrewCard, CrewStatsRow, MonthlyMileageGauge } from "@/components/crew-card";
import { InstagramBadge } from "@/components/instagram-link";
import { CREW_BADGE_TONES, crewAchievementGlow } from "@/components/crew-card-utils";
import { IconX } from "@/components/crewone-icons";
import { REGION_FILTERS, type RegionFilter } from "@/lib/card-styles";
import { regionEntryLabel, type CrewRegionEntry } from "@/lib/regions";
import type { CrewDirectoryData, CrewDirectoryEntry } from "@/lib/crew-directory";
import { formatKm } from "@/lib/format";

type SortKey = "score" | "members" | "km";

export type CrewDirectoryViewer = {
  loggedIn: boolean;
  myCrewId: string | null;
  memberStatus?: string;
};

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

export function CrewDirectory({ data, viewer }: { data: CrewDirectoryData; viewer?: CrewDirectoryViewer }) {
  const [region, setRegion] = useState<RegionFilter>("전체");
  const [sort, setSort] = useState<SortKey>("score");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<CrewDirectoryEntry | null>(null);

  const counts = new Map<string, number>();
  for (const e of data.entries) {
    const provinces = new Set<string>([e.region, ...(e.extraRegions ?? []).map((r) => r.region)]);
    for (const prov of provinces) counts.set(prov, (counts.get(prov) ?? 0) + 1);
  }

  const q = query.trim().toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  const filtered = sortEntries(
    data.entries.filter((e) => {
      if (
        region !== "전체" &&
        e.region !== region &&
        !(e.extraRegions ?? []).some((r) => r.region === region)
      ) {
        return false;
      }
      if (tokens.length === 0) return true;
      const hay = [
        e.name,
        e.tagline ?? "",
        e.region,
        e.regionCity ?? "",
        e.mainSpot ?? "",
        ...(e.extraRegions ?? []).flatMap((r) => [r.region, r.regionCity ?? "", r.mainSpot ?? ""]),
        e.description ?? "",
        e.regularRunInfo ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => hay.includes(t));
    }),
    sort,
  );

  return (
    <section id="crews" className="panel relative overflow-hidden p-5 sm:p-6">
      <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-blue-50 blur-3xl" />
      <div className="relative flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            🏟️ 지역별 인기 크루
          </h2>
          <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-slate-500">
            카드를 누르면 크루 소개가 열립니다. 이번 달 마일리지와 뱃지, Sub-3 주자까지 한눈에 확인해 보세요.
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

      {/* 크루 검색 — 크루명·지역(시/도·시/군/구)·메인 활동 장소·소개 키워드 실시간 검색 */}
      <div className="relative mt-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-slate-400" aria-hidden="true">
              🔎
            </span>
            <input
              type="search"
              data-testid="crew-search"
              aria-label="크루 검색"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="크루명 · 지역(시/도·시/군/구) · 메인 활동 장소 · 소개로 검색"
              className="field !pl-9 !py-2 !text-[13px]"
            />
            {query ? (
              <button
                type="button"
                aria-label="검색어 지우기"
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full px-1.5 py-0.5 text-[11px] font-bold text-slate-400 hover:bg-sky-50 hover:text-slate-600"
              >
                ✕
              </button>
            ) : null}
          </div>
          <span className="shrink-0 text-[11.5px] font-bold text-slate-500" data-testid="crew-search-count">
            {q || region !== "전체" ? `검색 결과 ${filtered.length}개` : `전체 ${data.entries.length}개 크루`}
          </span>
        </div>
      </div>

      {/* 지역 필터 칩 — 크루가 있는 지역만 간단히 */}
      <div className="relative mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="지역 선택">
        {(["전체", ...REGION_FILTERS.filter((r) => r !== "전체" && (counts.get(r) ?? 0) > 0)] as RegionFilter[]).map((r) => {
          const active = region === r;
          const count = r === "전체" ? data.entries.length : (counts.get(r) ?? 0);
          return (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRegion(r)}
              className={`rounded-full border px-3 py-1.5 text-[12px] font-bold transition-colors ${
                active
                  ? "border-blue-500 bg-blue-600 text-white"
                  : "border-sky-100 bg-white text-slate-600 hover:border-sky-300"
              }`}
            >
              {r}
              <span className={`ml-1 text-[10.5px] ${active ? "text-blue-100" : "text-slate-400"}`}>{count}</span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="relative mt-5 rounded-2xl border border-dashed border-sky-200 p-8 text-center">
          <p className="text-[14px] font-bold text-slate-900">
            {q
              ? `'${query.trim()}' 검색 결과가 없습니다.`
              : region === "전체"
                ? "아직 등록된 크루가 없습니다."
                : `${region} 지역의 크루가 아직 없습니다.`}
          </p>
          <p className="mt-1 text-[12px] text-slate-500">
            {q ? (
              <button type="button" onClick={() => setQuery("")} className="font-bold text-blue-600 hover:underline">
                검색어 지우고 전체 크루 보기 →
              </button>
            ) : (
              <>
                새 크루는 무료로 시작할 수 있어요.{" "}
                <Link href="/login?tab=signup" className="font-bold text-blue-600 hover:underline">
                  회원가입 →
                </Link>
              </>
            )}
          </p>
        </div>
      ) : (
        <div className="relative mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((e) => (
            <CrewCard key={e.id} entry={e} windowDays={data.windowDays} onSelect={setSelected} />
          ))}
        </div>
      )}

      {selected && (
        <CrewIntroModal
          entry={selected}
          seasonName={data.seasonName}
          seasonCrewCount={data.seasonCrewCount}
          windowDays={data.windowDays}
          viewer={viewer}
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
  viewer,
  onClose,
}: {
  entry: CrewDirectoryEntry;
  seasonName: string | null;
  seasonCrewCount: number;
  windowDays: number;
  viewer?: CrewDirectoryViewer;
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

  const infoRows: { label: string; value: string }[] = [];
  const allRegions: CrewRegionEntry[] = [
    { region: entry.region, regionCity: entry.regionCity, mainSpot: entry.mainSpot },
    ...(entry.extraRegions ?? []),
  ];
  if (allRegions.length > 1) {
    infoRows.push({ label: "활동 지역", value: allRegions.map(regionEntryLabel).join(" / ") });
  } else if (entry.mainSpot) {
    infoRows.push({ label: "메인 활동 장소", value: entry.mainSpot });
  }
  if (entry.regularRunInfo) infoRows.push({ label: "정기런 안내", value: entry.regularRunInfo });

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crew-intro-title"
      data-testid="crew-intro-modal"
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

        <div className={`crew-card ${entry.borderClass} ${crewAchievementGlow(entry) ? `crew-card-glow crew-card-glow--${crewAchievementGlow(entry)}` : ""} overflow-hidden !rounded-3xl`}>
          <div
            className="relative px-5 pt-5 pb-4 sm:px-6"
            style={{ background: `linear-gradient(135deg, ${entry.color}3d 0%, #eff6ff 55%, #ffffff 100%)` }}
          >
            <div className="flex items-center gap-3.5">
              <CrewAvatar name={entry.name} color={entry.color} avatarUrl={entry.avatarUrl} size={72} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    data-testid="crew-intro-region"
                    className="rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-bold text-slate-800"
                  >
                    📍 {entry.regionCity ? `${entry.region} ${entry.regionCity}` : entry.region}
                  </span>
                  {(entry.extraRegions ?? []).map((r, idx) => (
                    <span
                      key={`${r.region}-${r.regionCity ?? idx}`}
                      data-testid={`crew-intro-extra-region-${idx}`}
                      className="rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-bold text-slate-700"
                      title={regionEntryLabel(r)}
                    >
                      📍 {r.regionCity ? `${r.region} ${r.regionCity}` : r.region}
                    </span>
                  ))}
                  <span
                    className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold text-blue-700"
                    title={`최근 ${windowDays}일 활동 기준`}
                  >
                    ⚡ 활성 {entry.score}
                  </span>
                  {entry.seasonRank !== null && (
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-700">
                      이번 시즌 {entry.seasonRank}위
                    </span>
                  )}
                </div>
                <h2
                  id="crew-intro-title"
                  className={`mt-1.5 pr-8 pb-1 text-[24px] leading-snug font-extrabold tracking-tight text-slate-900 ${entry.fontClass}`}
                >
                  {entry.name}
                </h2>
              </div>
            </div>
            <p className="mt-1 text-[13px] font-semibold text-slate-700">
              {entry.tagline ?? "같이 달리는 사람들"}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-3">
              <CrewStatsRow entry={entry} size="lg" />
              {entry.instagramHandle ? (
                <InstagramBadge handle={entry.instagramHandle} testId="crew-intro-instagram" stopPropagation />
              ) : null}
            </div>

            {/* Sub-3 프리미엄 하이라이트 */}
            {entry.sub3Count > 0 ? (
              <div
                data-testid="crew-sub3-banner"
                className="mt-3 flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 px-3.5 py-2.5 text-white shadow-[0_10px_24px_-12px_rgba(249,115,22,0.85)]"
              >
                <span className="text-[20px] leading-none" aria-hidden="true">
                  🔥
                </span>
                <div className="min-w-0">
                  <div className="text-[13px] font-extrabold leading-tight">Sub-3 주자 {entry.sub3Count}명 보유</div>
                  <div className="mt-0.5 text-[11px] font-semibold text-white/90">
                    풀코스 3시간 이내, 함께 달리는 레이서가 있는 크루
                  </div>
                </div>
              </div>
            ) : null}

            {/* 이번 달 누적 마일리지 게이지 */}
            <div className="mt-3 rounded-2xl border border-sky-100 bg-white/85 px-3.5 py-3">
              <MonthlyMileageGauge km={entry.monthlyKm} targetKm={entry.monthlyTargetKm} large />
            </div>
          </div>

          <div className="space-y-3 border-t border-sky-100 px-5 py-4 sm:px-6">
            <p className={`text-[13.5px] leading-[1.75] whitespace-pre-line text-slate-700 ${entry.fontClass}`}>
              {entry.description ?? "아직 소개글이 없어요. 함께 달리다 보면 채워질 거예요."}
            </p>

            {entry.badges.length > 0 ? (
              <div className="flex flex-wrap gap-1.5" data-testid="crew-badges">
                {entry.badges.map((b) => (
                  <span
                    key={b.id}
                    title={b.hint}
                    data-testid={`crew-badge-${b.id}`}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${CREW_BADGE_TONES[b.tone]}`}
                  >
                    {b.icon} {b.label}
                  </span>
                ))}
              </div>
            ) : null}

            {infoRows.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {infoRows.map((row) => (
                  <div key={row.label} className="rounded-xl border border-sky-100 bg-sky-50/70 px-3 py-2.5">
                    <div className="text-[10px] font-bold text-slate-500">{row.label}</div>
                    <div className="mt-0.5 text-[12.5px] font-bold text-slate-900">{row.value}</div>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-sky-50/70 px-3.5 py-2.5 text-[12px] text-slate-600">
              <span>
                크루원 <b className="text-slate-900">{entry.memberCount}명</b>
              </span>
              <span>
                최근 {windowDays}일 <b className="text-slate-900">{formatKm(entry.recentKm)}km</b> · 러닝{" "}
                <b className="text-slate-900">{entry.recentRunCount}회</b>
              </span>
            </div>

            {entry.seasonTotalKm !== null ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5">
                <div className="text-[10.5px] font-bold text-blue-600">
                  {seasonName ?? "이번 시즌"} · 참전 {seasonCrewCount}개 크루
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 text-[12.5px] font-bold text-slate-900">
                  <span>
                    총 누적 <b className="text-blue-600">{formatKm(entry.seasonTotalKm)}km</b>
                  </span>
                  <span>1인 평균 {formatKm(entry.seasonAvgPerMemberKm ?? 0)}km</span>
                  {entry.seasonRank !== null ? <span>{entry.seasonRank}위</span> : null}
                </div>
              </div>
            ) : null}
          </div>

          {viewer?.loggedIn && viewer.myCrewId === entry.id ? null : (
            <div className="border-t border-sky-100 px-5 py-4 sm:px-6">
              {viewer?.loggedIn ? (
                <CrewApplyBox entryId={entry.id} crewName={entry.name} canApply={(viewer.memberStatus ?? "approved") === "approved"} />
              ) : (
                <>
                  <p className="text-[12px] text-slate-500">크루 코드만 받으면 바로 합류 — 크루장에게 코드를 요청하세요.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link href="/login?tab=signup" className="btn-primary flex-1 !py-2.5 !text-[13px]">
                      회원가입
                    </Link>
                    <Link href="/login?tab=signup" className="btn-ghost flex-1 !py-2.5 !text-[13px]">
                      크루 페이지 보기 →
                    </Link>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** 크루 소개 모달 하단 — 로그인한 회원이 바로 가입 신청 (크루장·운영진 승인 대기) */
function CrewApplyBox({ entryId, crewName, canApply }: { entryId: string; crewName: string; canApply: boolean }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function apply() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/crew/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crewId: entryId }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "가입 신청을 보내지 못했습니다.");
      }
      setMsg({ type: "ok", text: `${crewName}에 가입 신청을 보냈어요! 크루장·운영진 승인을 기다려 주세요.` });
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "가입 신청을 보내지 못했습니다." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <p className="text-[12px] text-slate-500">가입 신청을 보내면 크루장·운영진이 확인 후 승인해 드려요.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {msg?.type === "ok" ? (
          <div className="w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[12.5px] font-bold text-emerald-700" data-testid="crew-apply-message">
            ✅ {msg.text}
          </div>
        ) : (
          <button
            type="button"
            data-testid={`crew-apply-btn-${entryId}`}
            disabled={busy || !canApply}
            onClick={() => void apply()}
            className="btn-primary flex-1 !py-2.5 !text-[13px]"
          >
            {busy ? "신청 중…" : canApply ? "🙋 이 크루에 가입 신청하기" : "가입 승인 후 신청 가능"}
          </button>
        )}
        <Link href={`/crews/${entryId}`} className="btn-ghost flex-1 !py-2.5 !text-[13px]">
          크루 페이지 보기 →
        </Link>
      </div>
      {msg?.type === "err" ? (
        <p className="mt-2 text-[12px] font-semibold text-rose-600" data-testid="crew-apply-message">
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}
