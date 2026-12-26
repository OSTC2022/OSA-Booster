"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { CrewEmblem } from "@/components/crew-emblem";
import { CrewBadgeSummary } from "@/components/crew-badge-summary";
import { CrewCardFlipBack } from "@/components/crew-card-flip-back";
import { CrewDdayPill } from "@/components/crew-dday-pill";
import { MemberAvatarStack, MileageThemeBox, MonthlyMileageGauge, Sub3Badge } from "@/components/crew-card";
import { CrewSettingsGear } from "@/components/crew-settings-gear";
import { InstagramIconButton } from "@/components/instagram-link";
import { crewAchievementGlow } from "@/components/crew-card-utils";
import { countEarnedCrewBadges, type CrewBadgeResult } from "@/lib/crew-badges";
import {
  normalizeCrewEmblemFrameId,
  resolveCrewEmblemDisplay,
  type CrewEmblemFrameId,
  type CrewEmblemStats,
} from "@/lib/crew-emblem-frames";
import { REGION_FILTERS, type RegionFilter } from "@/lib/card-styles";
import {
  CREW_CARD_MIN_HEIGHT_CLASS,
  crewCardGlowClass,
  crewCardTopBarBackground,
  parseCrewCardCustomization,
  resolveCrewCardCustomization,
  type CrewCardCustomization,
} from "@/lib/crew-card-custom";
import { regionLabel, type CrewRegionEntry } from "@/lib/regions";
import type { CrewDirectoryData, CrewDirectoryEntry } from "@/lib/crew-directory";
import { formatKm } from "@/lib/format";

type SortKey = "score" | "members" | "km";

export type CrewDirectoryViewer = {
  loggedIn: boolean;
  myCrewId: string | null;
  memberStatus?: string;
  /** 플랫폼 총관리자 — 어느 크루든 ⚙ 크루 설정 가능 */
  isPlatformAdmin?: boolean;
  /** 이 회원이 크루장·운영진으로 관리할 수 있는 크루 id → 초대 코드 (해당 크루 상세 모달에만 ⚙ 노출) */
  manageableCrews?: Record<string, { inviteCode: string }>;
};

export type CrewIntroExtras = {
  badges: CrewBadgeResult[];
  /** 크루 뱃지 실측 통계 — 마일리지 창 색상 해금 미션 진행률용 (memberCount 는 hidden 시 null) */
  stats?: {
    memberCount?: number | null;
    attendanceCount?: number;
    totalKm?: number;
  } | null;
  /** 크루원 정보 공개 범위 반영 결과 (서버 응답 — 최신값) */
  memberCount?: number | null;
  memberAvatars?: { id: string; name: string; avatarUrl: string | null; avatarFrame?: string | null }[];
  memberVisibility?: string;
  /** 신규 크루원 모집 여부 — false 면 '모집 마감' 배지 + 가입 신청 버튼 비활성화 */
  acceptingMembers?: boolean;
  /** 원형 엠블럼 테두리 저장값 · 해금 통계 (공개 API 응답 — 최신값) */
  emblemFrame?: string | null;
  emblemStats?: CrewEmblemStats;
  hero: {
    regionRank: number;
    regionCrewCount: number;
    nationalRank: number;
    nationalCrewCount: number;
    monthlyAttendanceCount: number;
    memberBadgeTotal: number;
  };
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

export function CrewDirectory({
  data,
  viewer,
  initialSelectedCrewId = null,
}: {
  data: CrewDirectoryData;
  viewer?: CrewDirectoryViewer;
  /** 공개 캘린더·라이브 CTA 딥링크(/lounge?tab=crews&crew={id}) — 처음부터 그 크루 소개 모달을 연다 */
  initialSelectedCrewId?: string | null;
}) {
  const [region, setRegion] = useState<RegionFilter>("전체");
  const [sort, setSort] = useState<SortKey>("score");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedCrewId);
  // ⚙ 크루 설정 저장 직후 서버 refresh 를 기다리지 않고 그리드 타일·상세 모달에 즉시 반영하는 로컬 오버라이드
  const [customOverrides, setCustomOverrides] = useState<Record<string, CrewCardCustomization>>({});
  const [avatarOverrides, setAvatarOverrides] = useState<Record<string, string | null>>({});
  const [coverOverrides, setCoverOverrides] = useState<Record<string, string | null>>({});
  // 원형 엠블럼 테두리 저장 직후 서버 refresh 없이 그리드 타일·상세 모달에 즉시 반영
  const [emblemFrameOverrides, setEmblemFrameOverrides] = useState<Record<string, CrewEmblemFrameId | null>>({});
  // 원형 타일 ⚙ 모달의 대표 크루 뱃지(해금 조건) — 처음 열 때 크루별로 한 번만 불러온다
  const [tileBadges, setTileBadges] = useState<Record<string, CrewBadgeResult[]>>({});
  // 원형 타일 ⚙ 모달의 마일리지 창 색상 해금 미션 진행률용 통계
  const [tileStats, setTileStats] = useState<
    Record<string, { memberCount?: number | null; attendanceCount?: number; totalKm?: number }>
  >({});
  // 공개 범위(크루원 정보) 변경 직후 서버 디렉터리 TTL 캐시와 무관하게 타일 인원수·아바타를 즉시 맞춘다
  const [memberOverrides, setMemberOverrides] = useState<
    Record<string, { memberCount: number; memberAvatars: CrewDirectoryEntry["memberAvatars"] }>
  >({});

  const counts = new Map<string, number>();
  for (const e of data.entries) {
    const provinces = new Set<string>([e.region, ...(e.extraRegions ?? []).map((r) => r.region)]);
    for (const prov of provinces) counts.set(prov, (counts.get(prov) ?? 0) + 1);
  }

  // 활성 점수 상위 3개 크루 — 저장된 테두리가 없으면 자동으로 챔피언 골드 링(기존 골드 하이라이트와 동일)
  const topScoreIds = new Set(
    data.entries
      .filter((e) => e.score > 0 && (e.emblemStats.scoreRank ?? 99) <= 3)
      .map((e) => e.id),
  );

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

  const decorate = (e: CrewDirectoryEntry): CrewDirectoryEntry => {
    const hasCustom = Object.prototype.hasOwnProperty.call(customOverrides, e.id);
    const hasAvatar = Object.prototype.hasOwnProperty.call(avatarOverrides, e.id);
    const hasCover = Object.prototype.hasOwnProperty.call(coverOverrides, e.id);
    const hasMembers = Object.prototype.hasOwnProperty.call(memberOverrides, e.id);
    const hasEmblem = Object.prototype.hasOwnProperty.call(emblemFrameOverrides, e.id);
    if (!hasCustom && !hasAvatar && !hasCover && !hasMembers && !hasEmblem) return e;
    return {
      ...e,
      ...(hasCustom ? { cardCustomization: customOverrides[e.id] } : null),
      ...(hasAvatar ? { avatarUrl: avatarOverrides[e.id] } : null),
      ...(hasCover ? { coverImageUrl: coverOverrides[e.id] || null } : null),
      ...(hasMembers ? memberOverrides[e.id] : null),
      ...(hasEmblem ? { emblemFrame: emblemFrameOverrides[e.id] } : null),
    };
  };
  const shown = filtered.map(decorate);
  const selectedRaw = selectedId ? (data.entries.find((e) => e.id === selectedId) ?? null) : null;
  const selected = selectedRaw ? decorate(selectedRaw) : null;

  // 공개 API 로 크루 뱃지 + 최신 크루원 공개 정보(인원수·아바타)를 받아 타일·모달에 즉시 반영
  const refreshCrewPublicInfo = (crewId: string) => {
    fetch(`/api/crews/${encodeURIComponent(crewId)}/badges`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            badges?: CrewBadgeResult[];
            stats?: { memberCount?: number | null; attendanceCount?: number; totalKm?: number };
            memberCount?: number | null;
            memberAvatars?: CrewDirectoryEntry["memberAvatars"];
            acceptingMembers?: boolean;
          } | null,
        ) => {
          if (!d) return;
          if (Array.isArray(d.badges)) {
            setTileBadges((cur) => ({ ...cur, [crewId]: d.badges as CrewBadgeResult[] }));
          }
          if (d.stats) {
            setTileStats((cur) => ({ ...cur, [crewId]: d.stats ?? {} }));
          }
          setMemberOverrides((cur) => ({
            ...cur,
            [crewId]: {
              memberCount: typeof d.memberCount === "number" ? d.memberCount : 0,
              memberAvatars: Array.isArray(d.memberAvatars) ? d.memberAvatars : [],
            },
          }));
        },
      )
      .catch(() => {});
  };

  const loadTileBadges = (crewId: string) => {
    if (tileBadges[crewId]) return;
    refreshCrewPublicInfo(crewId);
  };
  const handleTileStyleSaved = (crewId: string, next: CrewCardCustomization) => {
    setCustomOverrides((cur) => ({ ...cur, [crewId]: next }));
    // 공개 범위 변경 직후 타일 인원수·아바타도 새로고침 없이 즉시 맞춘다
    refreshCrewPublicInfo(crewId);
  };
  const handleEmblemFrameSaved = (crewId: string, next: CrewEmblemFrameId) => {
    setEmblemFrameOverrides((cur) => ({ ...cur, [crewId]: normalizeCrewEmblemFrameId(next) }));
  };

  return (
    <section id="crews" className="panel relative overflow-hidden p-5 sm:p-6">
      <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-blue-50 blur-3xl" />
      <div className="relative flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            지역별 인기 크루
          </h2>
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
            <input
              type="search"
              data-testid="crew-search"
              aria-label="크루 검색"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="크루명·지역·장소 검색"
              className="field !pl-3.5 !py-2 !text-[13px]"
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
        /* 초간결 원형 크루 심볼 그리드 — 수십~수백 개 크루도 한 화면에 시원하게 */
        <div
          className="relative mt-5 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8"
          data-testid="crew-symbol-grid"
        >
          {shown.map((e) => (
            <CrewSymbolTile
              key={e.id}
              entry={e}
              highlighted={topScoreIds.has(e.id)}
              viewer={viewer}
              crewBadges={tileBadges[e.id]}
              mileageStats={tileStats[e.id]}
              onSelect={(entry) => setSelectedId(entry.id)}
              onOpenGear={loadTileBadges}
              onCardStyleSaved={handleTileStyleSaved}
              onCoverChange={(crewId, url) => setCoverOverrides((cur) => ({ ...cur, [crewId]: url }))}
              onAvatarChange={(crewId, url) => setAvatarOverrides((cur) => ({ ...cur, [crewId]: url }))}
              onEmblemFrameSaved={handleEmblemFrameSaved}
            />
          ))}
        </div>
      )}

      {selected && (
        <CrewIntroModal
          key={selected.id}
          entry={selected}
          seasonName={data.seasonName}
          seasonCrewCount={data.seasonCrewCount}
          windowDays={data.windowDays}
          viewer={viewer}
          onCardStyleSaved={handleTileStyleSaved}
          onEmblemFrameSaved={handleEmblemFrameSaved}
          onClose={() => setSelectedId(null)}
        />
      )}
    </section>
  );
}

/** 지역별 인기 크루 — 원형 로고 심볼 타일 (클릭 시 크루 상세 카드 모달 · 관리 크루는 우상단 ⚙ 배지로 바로 설정) */
function CrewSymbolTile({
  entry: e,
  highlighted,
  viewer,
  crewBadges,
  mileageStats,
  onSelect,
  onOpenGear,
  onCardStyleSaved,
  onCoverChange,
  onAvatarChange,
  onEmblemFrameSaved,
}: {
  entry: CrewDirectoryEntry;
  highlighted: boolean;
  viewer?: CrewDirectoryViewer;
  crewBadges?: CrewBadgeResult[];
  mileageStats?: { memberCount?: number | null; attendanceCount?: number; totalKm?: number };
  onSelect: (entry: CrewDirectoryEntry) => void;
  onOpenGear: (crewId: string) => void;
  onCardStyleSaved: (crewId: string, next: CrewCardCustomization) => void;
  onCoverChange: (crewId: string, url: string) => void;
  onAvatarChange: (crewId: string, url: string | null) => void;
  onEmblemFrameSaved: (crewId: string, next: CrewEmblemFrameId) => void;
}) {
  const glow = crewAchievementGlow(e);
  // 원형 엠블럼 테두리 — 저장된 업적 테두리가 있으면 그것을, 없으면 기존처럼 TOP 3 골드 / 목표 달성 글로우 / 화이트
  const emblemStatsEff: CrewEmblemStats = {
    ...e.emblemStats,
    memberCount: mileageStats?.memberCount ?? e.emblemStats.memberCount ?? e.memberCount,
    totalKm: mileageStats?.totalKm ?? e.emblemStats.totalKm ?? 0,
    attendanceCount: mileageStats?.attendanceCount ?? e.emblemStats.attendanceCount ?? 0,
  };
  const emblemDisplay = resolveCrewEmblemDisplay({
    stored: e.emblemFrame,
    stats: emblemStatsEff,
    highlighted,
    glow,
  });
  // ⚙ 크루 설정 — 크루장·운영진(본인이 관리하는 크루) 또는 총관리자에게만 원형 심볼 우상단 ⚙ 배지 노출
  const manageable = viewer?.manageableCrews?.[e.id] ?? null;
  const canManage = Boolean(viewer?.loggedIn && (viewer.isPlatformAdmin || manageable));
  const inviteLink = manageable?.inviteCode
    ? `${typeof window !== "undefined" ? window.location.origin : "https://crewone.co.kr"}/login?code=${manageable.inviteCode}`
    : "";
  // ⚙ 크루 설정 — 지역 · 크루원 정보 공개 범위를 원형 타일 한 줄 설명에도 반영
  const tileShowRegion = !e.cardCustomization.hidden.includes("region");
  const tileShowCount = e.cardCustomization.memberVisibility !== "hidden";
  const subLabel =
    [tileShowRegion ? (e.regionCity ?? e.region) : null, tileShowCount ? `${e.memberCount}명` : null]
      .filter(Boolean)
      .join(" · ") || "크루 상세";
  return (
    <div className="group relative min-w-0" data-testid={`crew-symbol-tile-${e.id}`}>
      <button
        type="button"
        data-testid={`crew-symbol-${e.id}`}
        data-crew-id={e.id}
        data-highlighted={highlighted ? "true" : "false"}
        title={`${e.name} — ${subLabel}`}
        aria-label={`${e.name} 크루 상세 카드 열기 (${subLabel})`}
        onClick={() => onSelect(e)}
        className="flex w-full min-w-0 flex-col items-center justify-start gap-2 rounded-2xl px-1 py-1.5 text-center outline-none transition focus-visible:ring-2 focus-visible:ring-blue-300"
      >
        {/* 정원 고정: 링 84×84(테두리 3px+2px+아바타 74px) — 이름 줄 수와 무관하게 상단 y좌표·정원 동일 */}
        <CrewEmblem
          name={e.name}
          color={e.color}
          avatarUrl={e.avatarUrl}
          visualId={emblemDisplay.visualId}
          size={74}
          outerTestId={`crew-symbol-ring-${e.id}`}
          innerTestId={`crew-symbol-ring-inner-${e.id}`}
          className="transition duration-200 group-hover:-translate-y-0.5"
        />
        <span className="flex w-full min-w-0 flex-col items-center gap-0.5">
          <span
            className={`line-clamp-2 w-full break-words text-[12.5px] leading-snug font-extrabold text-slate-900 transition-colors group-hover:text-blue-700 ${e.fontClass}`}
          >
            {e.name}
          </span>
          <span
            data-testid={`crew-symbol-sublabel-${e.id}`}
            className="w-full truncate text-[10px] leading-tight font-bold text-slate-400"
          >
            {subLabel}
          </span>
        </span>
      </button>
      {!e.acceptingMembers ? (
        <span
          data-testid={`crew-symbol-closed-${e.id}`}
          className="pointer-events-none absolute left-1/2 top-[69px] z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-700/90 px-1.5 py-[2px] text-[9px] leading-none font-extrabold text-white shadow-sm"
        >
          모집 마감
        </span>
      ) : null}
      {canManage ? (
        /* 원형 심볼(84×84) 우상단 모서리 — 링 중심에서 반지름 42px·45° 지점에 26×26 ⚙ 배지 중심을 둔다.
           바깥 래퍼 기준 left: calc(50% + 17px), top: 5px → 버튼 중심이 (타일 중앙 +30px, 18px) = 링 우상단 위.
           절대 배치라 원형 심볼 크기·정원(0.00px 오차)에는 전혀 영향을 주지 않고, 클릭은 stopPropagation 으로 상세 모달을 열지 않는다. */
        <div
          className="absolute z-10 transition duration-200 group-hover:-translate-y-0.5"
          style={{ left: "calc(50% + 17px)", top: 5 }}
          onClick={(ev) => ev.stopPropagation()}
          data-testid={`crew-symbol-gear-slot-${e.id}`}
        >
          <CrewSettingsGear
            crewId={e.id}
            inviteCode={manageable?.inviteCode ?? ""}
            inviteLink={inviteLink}
            coverUrl={e.coverImageUrl ?? ""}
            crewBadges={crewBadges ?? []}
            crewName={e.name}
            crewTagline={e.tagline ?? "같이 달리는 사람들"}
            crewColor={e.color}
            crewAvatarUrl={e.avatarUrl}
            crewBorderClass={e.borderClass}
            crewFontClass={e.fontClass}
            cardCustomization={e.cardCustomization}
            monthlyKm={e.monthlyKm}
            monthlyTargetKm={e.monthlyTargetKm}
            mileageStats={{
              memberCount: mileageStats?.memberCount ?? e.emblemStats.memberCount ?? e.memberCount,
              attendanceCount: mileageStats?.attendanceCount ?? e.emblemStats.attendanceCount ?? 0,
              totalKm: mileageStats?.totalKm ?? e.emblemStats.totalKm ?? 0,
            }}
            emblemFrame={e.emblemFrame}
            emblemStats={emblemStatsEff}
            emblemHighlighted={highlighted}
            emblemGlow={glow}
            onCardStyleSaved={(next) => onCardStyleSaved(e.id, next)}
            onEmblemFrameSaved={(next) => onEmblemFrameSaved(e.id, next)}
            onCoverChange={(url) => onCoverChange(e.id, url)}
            onAvatarChange={(url) => onAvatarChange(e.id, url)}
            onOpen={() => onOpenGear(e.id)}
            testIdPrefix={`crew-symbol-${e.id}-gear`}
            compact
            stopPropagation
          />
        </div>
      ) : null}
    </div>
  );
}

export function CrewIntroModal({
  entry,
  seasonName,
  seasonCrewCount,
  windowDays,
  viewer,
  onCardStyleSaved,
  onEmblemFrameSaved,
  onClose,
  overlayClassName = "z-[70]",
  hideApply = false,
  switcher = null,
  onPageLinkClick,
}: {
  entry: CrewDirectoryEntry;
  seasonName: string | null;
  seasonCrewCount: number;
  windowDays: number;
  viewer?: CrewDirectoryViewer;
  /** 상세 모달 ⚙ 설정 저장 직후 광장 그리드 타일에도 즉시 반영하고 싶을 때 (크루 id, 저장된 꾸미기) */
  onCardStyleSaved?: (crewId: string, next: CrewCardCustomization) => void;
  /** 원형 엠블럼 테두리 저장 직후 광장 그리드 타일에도 즉시 반영 */
  onEmblemFrameSaved?: (crewId: string, next: CrewEmblemFrameId) => void;
  onClose: () => void;
  /** 오버레이 z-index 클래스 — 운영자 콘솔 드로어(z-80)·관리자 빠른 메뉴(z-92) 위에 띄울 때 "z-[120]" 등으로 덮어쓴다 */
  overlayClassName?: string;
  /** 크루 가입 신청 박스 숨김 — 운영자 콘솔 회원 관리에서 카드만 미리 볼 때 */
  hideApply?: boolean;
  /** 여러 크루 카드 전환 칩 바 — 운영자 콘솔 회원 상세(소속 크루 2개 이상)에서 사용 */
  switcher?: {
    options: { id: string; name: string; color: string }[];
    activeId: string;
    onSelect: (id: string) => void;
  } | null;
  /** 「크루 페이지 보기」 클릭 시 처리 — 없으면 모달만 닫는다 (운영자 콘솔은 드로어도 함께 닫기 위해 넘긴다) */
  onPageLinkClick?: () => void;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        // ⚙ 크루 설정 모달(위에 열린 모달)이 있으면 그 모달만 Esc 로 닫는다
        // capture 단계에서 먼저 검사해야 ⚙ 모달이 닫히기 전에 DOM 상태를 확인할 수 있다
        if (document.querySelector('[data-testid$="-gear-modal"]')) return;
        onClose();
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // MY CREW 카드와 동일한 크루 뱃지 아이콘 줄 · 3칸 지표 — 모달이 열릴 때 공개 API 로 불러온다
  const [extras, setExtras] = useState<CrewIntroExtras | null>(null);
  const reloadExtras = () => {
    fetch(`/api/crews/${encodeURIComponent(entry.id)}/badges`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: (CrewIntroExtras & { ok?: boolean }) | null) => {
        if (d && d.ok !== false && Array.isArray(d.badges)) setExtras(d);
      })
      .catch(() => {});
  };
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/crews/${encodeURIComponent(entry.id)}/badges`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: (CrewIntroExtras & { ok?: boolean }) | null) => {
        if (!cancelled && d && d.ok !== false && Array.isArray(d.badges)) setExtras(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.id]);

  // ⚙ 크루 설정 저장 · 커버 업로드 즉시 모달 카드에 반영하기 위한 로컬 오버라이드 (모달은 크루 id 로 key 리마운트)
  const [customOverride, setCustomOverride] = useState<CrewCardCustomization | null>(null);
  const [coverOverride, setCoverOverride] = useState<string | undefined>(undefined);
  const [emblemOverride, setEmblemOverride] = useState<CrewEmblemFrameId | null | undefined>(undefined);
  // 전체 모달 카드 3D 플립 — 크루 카드 우상단 `↻` → 모달 전체가 뒤집히며 크루 커버 사진 1장만 크게 보인다
  // (다른 크루로 바뀌면 아래 파생값이 자동으로 앞면으로 돌아간다 · 닫히면 언마운트로 초기화)
  const [photoFlipCrewId, setPhotoFlipCrewId] = useState<string | null>(null);
  const photoFlipped = photoFlipCrewId === entry.id;

  if (typeof document === "undefined") return null;

  const crewBadgeData = extras;
  const achievementGlow = crewAchievementGlow(entry);
  // 원형 엠블럼 테두리 — 최신 공개 API 응답(extras) 우선, 저장 직후에는 로컬 오버라이드
  const storedEmblemFrame =
    emblemOverride !== undefined
      ? emblemOverride
      : extras && extras.emblemFrame !== undefined
        ? extras.emblemFrame
        : entry.emblemFrame;
  const emblemStatsEff: CrewEmblemStats = {
    ...entry.emblemStats,
    ...(extras?.emblemStats ?? {}),
  };
  const emblemHighlighted = entry.score > 0 && (emblemStatsEff.scoreRank ?? 99) <= 3;
  const emblemDisplay = resolveCrewEmblemDisplay({
    stored: storedEmblemFrame,
    stats: emblemStatsEff,
    highlighted: emblemHighlighted,
    glow: achievementGlow,
  });
  // 모집 마감 여부 — 최신 공개 API 응답(extras)을 우선 사용
  const accepting = extras?.acceptingMembers ?? entry.acceptingMembers;
  // MY CREW 카드 꾸미기 — 포인트 색상 · 글로우 · 대표 뱃지 (해금 해석: 불러오기 전에는 저장값 그대로)
  const cardCustom = resolveCrewCardCustomization(
    customOverride ?? entry.cardCustomization ?? parseCrewCardCustomization(null),
    {
      earnedBadges: crewBadgeData ? countEarnedCrewBadges(crewBadgeData.badges) : 99,
      memberCount: extras?.stats?.memberCount ?? entry.memberCount,
      attendanceCount: extras?.stats?.attendanceCount ?? 0,
      totalKm: extras?.stats?.totalKm ?? 0,
    },
  );
  const glow = crewCardGlowClass(cardCustom.glow) ? cardCustom.glow : achievementGlow;
  const glowClass = glow ? `crew-card-glow crew-card-glow--${glow}` : "";
  const coverUrl = coverOverride !== undefined ? coverOverride : (entry.coverImageUrl ?? "");
  const hasCover = Boolean(coverUrl);
  const heroExtras = crewBadgeData?.hero ?? null;
  // ⚙ 크루 설정 — 표시 항목 ON/OFF (hidden 에 들어 있는 항목은 모달 카드에서도 숨김)
  const hideCrewItem = (id: string) => cardCustom.hidden.includes(id);
  const showRegion = !hideCrewItem("region");
  const showPlace = !hideCrewItem("place");
  const showAbout = !hideCrewItem("about");
  const showRegularRun = !hideCrewItem("regularRun");
  const showSeason = !hideCrewItem("season");
  // 크루원 정보 공개 범위 (full · avatars · count · hidden) — 최신 API 응답(extras)의 인원수·아바타를 우선 사용
  const memberVis = cardCustom.memberVisibility;
  const memberCountEff =
    extras && extras.memberCount !== undefined ? (extras.memberCount ?? 0) : entry.memberCount;
  const memberAvatarsEff =
    extras && Array.isArray(extras.memberAvatars) ? extras.memberAvatars : (entry.memberAvatars ?? []);
  const showMembersBlock = !hideCrewItem("members") && memberVis !== "hidden";
  const showMemberCount = showMembersBlock && (memberVis === "full" || memberVis === "avatars" || memberVis === "count");
  const showMemberAvatars =
    showMembersBlock && (memberVis === "full" || memberVis === "avatars") && memberAvatarsEff.length > 0;
  const showMemberNames = memberVis === "full";
  // 해당 크루의 크루장·운영진(또는 총관리자)에게만 ⚙ 노출
  const manageable = viewer?.manageableCrews?.[entry.id] ?? null;
  const canManage = Boolean(viewer?.loggedIn && (viewer.isPlatformAdmin || manageable));
  const rankAlone = heroExtras ? heroExtras.regionCrewCount <= 1 && heroExtras.regionRank === 1 : false;
  const allDetailStats = [
    {
      key: "region-rank",
      hideKey: "regionRank",
      label: "지역 순위",
      value: heroExtras ? (rankAlone ? (showRegion ? `${entry.region} 1위` : "1위") : `${heroExtras.regionRank}위`) : "—",
      sub: heroExtras
        ? rankAlone
          ? `전국 ${heroExtras.nationalRank}위 · ${heroExtras.nationalCrewCount}크루`
          : showRegion
            ? `${entry.region} ${heroExtras.regionCrewCount}크루 · 전국 ${heroExtras.nationalRank}위`
            : `${heroExtras.regionCrewCount}크루 · 전국 ${heroExtras.nationalRank}위`
        : "",
      title: heroExtras
        ? `${showRegion ? `${entry.region} ` : ""}${heroExtras.regionRank}위 / ${heroExtras.regionCrewCount}크루 · 전국 ${heroExtras.nationalRank}위 / ${heroExtras.nationalCrewCount}크루 (이번 달 마일리지 기준)`
        : "지역 순위",
      testId: "crew-detail-stat-region-rank",
    },
    {
      key: "monthly-attendance",
      hideKey: "attendance",
      label: "이달 출석",
      value: heroExtras ? `${heroExtras.monthlyAttendanceCount}회` : "—",
      sub: "정기런 출석 인정",
      title: "이번 달(KST) 정기런 출석 인정 총 횟수",
      testId: "crew-detail-stat-monthly-attendance",
    },
    {
      key: "member-badges",
      hideKey: "badgeCount",
      label: "크루 뱃지",
      value: heroExtras ? `총 ${heroExtras.memberBadgeTotal}개` : "—",
      sub: memberVis === "hidden" ? "전체 합계" : `크루원 ${memberCountEff}명 합계`,
      title: "크루원 전체가 획득한 뱃지 수 합계",
      testId: "crew-detail-stat-member-badges",
    },
  ];
  const detailStats = allDetailStats.filter((st) => !hideCrewItem(st.hideKey));
  const detailStatCols = detailStats.length >= 3 ? "grid-cols-3" : detailStats.length === 2 ? "grid-cols-2" : "grid-cols-1";
  const infoRows: { label: string; value: string }[] = [];
  const allRegions: CrewRegionEntry[] = [
    { region: entry.region, regionCity: entry.regionCity, mainSpot: entry.mainSpot },
    ...(entry.extraRegions ?? []),
  ];
  if (showRegion) {
    const regionText = allRegions
      .map((r) => regionLabel(r.region, r.regionCity))
      .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i)
      .join(" / ");
    if (regionText) infoRows.push({ label: "활동 지역", value: regionText });
  }
  if (showPlace) {
    const spots = allRegions
      .map((r) => (r.mainSpot ?? "").trim())
      .filter((s, i, arr) => Boolean(s) && arr.indexOf(s) === i);
    if (spots.length > 0) infoRows.push({ label: "활동 장소", value: spots.join(" / ") });
  }
  if (showRegularRun && entry.regularRunInfo) infoRows.push({ label: "정기런 안내", value: entry.regularRunInfo });

  const inviteLink = manageable?.inviteCode
    ? `${typeof window !== "undefined" ? window.location.origin : "https://crewone.co.kr"}/login?code=${manageable.inviteCode}`
    : "";

  return createPortal(
    <div
      className={`fixed inset-0 ${overlayClassName} flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-sm sm:items-center sm:p-6`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="crew-intro-title"
      data-testid="crew-intro-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="crew-intro-panel"
        className="animate-pop relative max-h-[92vh] w-full max-w-md [perspective:1600px]"
      >
        {/* 모달 카드 전체 3D 플립 — 앞면: 크루 카드 + 소개·가입·하단 버튼 / 뒷면: 크루 커버 사진 1장만 크게 */}
        <div
          data-testid="crew-detail-flip"
          data-flipped={photoFlipped ? "true" : "false"}
          className={`relative max-h-[92vh] transition-transform duration-500 ease-out [transform-style:preserve-3d] ${
            photoFlipped ? "[transform:rotateY(180deg)]" : "[transform:rotateY(0deg)]"
          }`}
        >
          {/* 앞면 — 크루 카드 · 소개 · 가입 · 하단 버튼 (내부 스크롤) */}
          <div
            data-testid="crew-detail-front"
            inert={photoFlipped}
            aria-hidden={photoFlipped}
            className={`max-h-[92vh] overflow-y-auto overscroll-contain rounded-3xl border border-blue-200 bg-white shadow-[0_30px_80px_-30px_rgba(37,99,235,0.5)] [-webkit-backface-visibility:hidden] [backface-visibility:hidden] ${
              photoFlipped ? "pointer-events-none" : ""
            }`}
          >
            {/* 소속 크루 2개 이상 전환 칩 — 스크롤해도 상단에 붙는다 (운영자 콘솔 회원 상세) */}
            {switcher && switcher.options.length > 1 ? (
              <div
                data-testid="crew-intro-switcher"
                className="sticky top-0 z-30 flex flex-wrap items-center gap-1.5 border-b border-sky-100 bg-sky-50/95 px-4 py-2.5 backdrop-blur-sm"
              >
                <span className="text-[10.5px] font-extrabold tracking-wide text-slate-500">🪪 크루 카드</span>
                {switcher.options.map((opt) => {
                  const active = opt.id === switcher.activeId;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      data-testid={`crew-intro-switcher-${opt.id}`}
                      onClick={() => {
                        if (!active) switcher.onSelect(opt.id);
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11.5px] font-extrabold transition ${
                        active
                          ? "text-white shadow-sm"
                          : "border border-sky-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
                      }`}
                      style={active ? { background: opt.color || "#2563eb" } : undefined}
                    >
                      {opt.name}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {/* 크루방 히어로 카드 · MY CREW 와 동일한 디자인 언어 — 3D 플립(커버 단체사진) */}
            <article
              data-testid="crew-detail-card"
              data-has-cover={hasCover ? "true" : "false"}
              data-member-visibility={memberVis}
              onClick={(e) => {
                // 기존처럼 카드 본문(제목·빈 곳)을 눌러도 뒤집힌다 — 버튼·링크·입력 등 인터랙티브 요소 클릭은 제외
                const target = e.target as HTMLElement | null;
                if (target && target.closest('button, a, input, textarea, select, label, [role="button"], [data-no-flip]')) return;
                setPhotoFlipCrewId(entry.id);
              }}
              className={`crew-card ${entry.borderClass} ${glowClass} relative cursor-pointer overflow-hidden !rounded-b-none !border-0 !border-b !border-b-sky-100 !p-0 !shadow-none`}
            >
              <span
                className="absolute inset-x-0 top-0 z-10 h-1.5"
                style={{ background: crewCardTopBarBackground(cardCustom.topColor, entry.color) }}
                aria-hidden="true"
                data-testid="crew-detail-topbar"
              />
              {/* 우측 상단 액션 — [인스타] [⚙] [↻] 기존 자리 그대로 (↻ 는 커버가 있거나 관리자일 때) */}
              <div
                data-testid="crew-detail-front-actions"
                className="absolute top-1.5 right-1.5 z-20 flex items-center gap-2"
              >
                <InstagramIconButton handle={entry.instagramHandle} testId="crew-intro-instagram" stopPropagation />
                {canManage ? (
                  <CrewSettingsGear
                    crewId={entry.id}
                    inviteCode={manageable?.inviteCode ?? ""}
                    inviteLink={inviteLink}
                    coverUrl={coverUrl}
                    crewBadges={crewBadgeData?.badges ?? []}
                    crewName={entry.name}
                    crewTagline={entry.tagline ?? "같이 달리는 사람들"}
                    crewColor={entry.color}
                    crewAvatarUrl={entry.avatarUrl}
                    crewBorderClass={entry.borderClass}
                    crewFontClass={entry.fontClass}
                    cardCustomization={cardCustom}
                    monthlyKm={entry.monthlyKm}
                    monthlyTargetKm={entry.monthlyTargetKm}
                    mileageStats={{
                      memberCount: extras?.stats?.memberCount ?? entry.memberCount,
                      attendanceCount: extras?.stats?.attendanceCount ?? emblemStatsEff.attendanceCount ?? 0,
                      totalKm: extras?.stats?.totalKm ?? emblemStatsEff.totalKm ?? 0,
                    }}
                    emblemFrame={storedEmblemFrame ?? null}
                    emblemStats={emblemStatsEff}
                    emblemHighlighted={emblemHighlighted}
                    emblemGlow={achievementGlow}
                    onCardStyleSaved={(next) => {
                      setCustomOverride(next);
                      onCardStyleSaved?.(entry.id, next);
                      // 공개 범위 변경 직후 최신 서버 응답(인원수·아바타)으로 다시 불러온다
                      window.setTimeout(reloadExtras, 150);
                    }}
                    onEmblemFrameSaved={(next) => {
                      setEmblemOverride(next);
                      onEmblemFrameSaved?.(entry.id, next);
                    }}
                    onCoverChange={(url) => setCoverOverride(url)}
                    testIdPrefix="crew-detail-gear"
                  />
                ) : null}
                {hasCover || canManage ? (
                  <button
                    type="button"
                    data-testid="crew-detail-flip-button"
                    aria-label="카드 뒤집기"
                    title="뒤집어서 크루 단체사진(커버) 크게 보기"
                    onClick={() => setPhotoFlipCrewId(entry.id)}
                    className="inline-flex h-8 w-8 shrink-0 aspect-square items-center justify-center rounded-full border border-white/80 bg-white/85 text-slate-600 shadow-[0_6px_16px_-10px_rgba(15,23,42,0.55)] backdrop-blur-sm transition hover:border-blue-300 hover:bg-white hover:text-blue-700 active:scale-95"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                      <path d="M21 3v6h-6" />
                    </svg>
                  </button>
                ) : null}
              </div>
              {hasCover ? (
                <div className="pointer-events-none absolute inset-0" aria-hidden="true" data-testid="crew-detail-cover">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={coverUrl}
                    alt=""
                    className="h-full w-full object-cover object-center"
                  />
                  <div className="room-hero-cover-scrim absolute inset-0" />
                </div>
              ) : (
                <>
                  <div
                    className="pointer-events-none absolute inset-x-0 top-1.5 h-28"
                    style={{ background: `linear-gradient(135deg, ${entry.color}22, transparent 72%)` }}
                    aria-hidden="true"
                  />
                  <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-sky-200/25 blur-3xl" aria-hidden="true" />
                </>
              )}

              <div className={`relative flex flex-1 flex-col p-5 ${CREW_CARD_MIN_HEIGHT_CLASS}`}>
                {/* 상단 여백 — 우측 상단 [인스타] [⚙] [↻] 아이콘 자리 */}
                <div className="flex min-h-[30px] items-center justify-end pr-[84px]" />

                <div className="mt-1 flex items-start gap-3">
                  <span data-testid="crew-detail-avatar" className="flex shrink-0">
                    <CrewEmblem
                      name={entry.name}
                      color={entry.color}
                      avatarUrl={entry.avatarUrl}
                      visualId={emblemDisplay.visualId}
                      size={56}
                      outerTestId={`crew-detail-avatar-ring-${entry.id}`}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2
                      id="crew-intro-title"
                      className={`min-w-0 max-w-full pr-8 leading-snug break-words text-[22px] font-extrabold tracking-tight text-slate-900 sm:text-[24px] ${entry.fontClass}`}
                    >
                      {entry.name}
                    </h2>
                    <p className={`mt-0.5 text-[12.5px] text-slate-500 ${entry.fontClass}`}>
                      {entry.tagline ?? "같이 달리는 사람들"}
                    </p>
                    {entry.dday ? (
                      <div className="mt-1.5" data-testid="crew-detail-dday-row">
                        <CrewDdayPill dday={entry.dday} testId="crew-detail-dday" />
                      </div>
                    ) : null}
                    {!accepting ? (
                      <span
                        data-testid="crew-detail-recruiting-closed"
                        className="mt-1.5 inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-extrabold text-slate-600 ring-1 ring-slate-200"
                      >
                        모집 마감
                      </span>
                    ) : null}
                    <div
                      className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5"
                      data-testid="crew-detail-members"
                      data-member-visibility={memberVis}
                    >
                      {showMemberCount ? (
                        <div className="flex items-end gap-1.5">
                          <span className="text-[17px] leading-none font-extrabold tabular-nums text-slate-900">
                            {memberCountEff}
                          </span>
                          <span className="text-[11px] leading-none font-bold text-slate-400">크루원</span>
                        </div>
                      ) : null}
                      {showMemberAvatars ? (
                        <MemberAvatarStack
                          avatars={memberAvatarsEff}
                          total={memberCountEff}
                          size={24}
                          testIdPrefix="crew-detail"
                          hideNames={!showMemberNames}
                        />
                      ) : null}
                      {!hideCrewItem("sub3") && entry.sub3Count > 0 ? (
                        <span data-testid="crew-sub3-banner" className="inline-flex">
                          <Sub3Badge count={entry.sub3Count} compact />
                        </span>
                      ) : null}
                    </div>
                    {showMemberNames && showMemberAvatars ? (
                      <p
                        data-testid="crew-detail-member-names"
                        className="mt-1.5 line-clamp-1 text-[10.5px] font-bold text-slate-500"
                      >
                        {memberAvatarsEff.map((m) => m.name).join(" · ")}
                        {memberCountEff > memberAvatarsEff.length
                          ? ` 외 ${memberCountEff - memberAvatarsEff.length}명`
                          : ""}
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* 메탈릭 크루 뱃지 아이콘 줄 — MY CREW 카드와 동일 (호버·터치 툴팁) */}
                {crewBadgeData && !hideCrewItem("badges") ? (
                  <CrewBadgeSummary
                    badges={crewBadgeData.badges}
                    pickedIds={cardCustom.badgeIds}
                    testId="crew-detail-badges"
                    className="mt-3"
                  />
                ) : null}

                {/* 하단 고정 블록 — 3칸 지표 → 마일리지 게이지 (mt-auto 로 카드 맨 바닥에 고정) */}
                <div className="mt-auto pt-3" data-testid="crew-detail-bottom">
                {/* 하단 3칸 지표 — 지역 순위 · 이달 출석 · 크루 뱃지 (MY CREW 카드와 동일) */}
                {detailStats.length > 0 ? (
                <div className={`grid ${detailStatCols} gap-1.5`} data-testid="crew-detail-stats">
                  {detailStats.map((s) => (
                    <div
                      key={s.key}
                      data-testid={s.testId}
                      title={s.title}
                      className="min-w-0 rounded-xl border border-sky-100 bg-white/85 px-1.5 py-2 text-center backdrop-blur-sm"
                    >
                      <div className="truncate text-[9.5px] leading-none font-bold text-slate-500">{s.label}</div>
                      <div className="mt-1 truncate text-[14px] leading-none font-extrabold tracking-tight text-slate-900 tabular-nums">
                        {s.value}
                      </div>
                      <div className="mt-1 truncate text-[9px] leading-none font-semibold text-slate-400">{s.sub}</div>
                    </div>
                  ))}
                </div>
                ) : null}

                {/* 마일리지 게이지 — MY CREW 카드와 같은 2줄 표기 (마일리지 / 목표 Nkm · Nkm N%) — 마일리지 창 색상 테마 적용 */}
                {!hideCrewItem("gauge") ? (
                  <MileageThemeBox theme={cardCustom.mileageTheme} data-testid="crew-detail-gauge">
                    <MonthlyMileageGauge
                      km={entry.monthlyKm}
                      targetKm={entry.monthlyTargetKm}
                      large
                      variant="simple"
                      theme={cardCustom.mileageTheme}
                    />
                  </MileageThemeBox>
                ) : null}
                </div>
              </div>
            </article>

            <div className="space-y-3 bg-white px-5 py-4">
              {showAbout ? (
                <p
                  data-testid="crew-detail-about"
                  className={`text-[13px] leading-[1.75] whitespace-pre-line text-slate-700 ${entry.fontClass}`}
                >
                  {entry.description ?? "아직 소개글이 없어요. 함께 달리다 보면 채워질 거예요."}
                </p>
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

              {showSeason && entry.seasonTotalKm !== null ? (
                <div
                  data-testid="crew-detail-season-line"
                  className="flex flex-wrap items-baseline gap-x-2 rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-1.5 text-[11.5px] font-bold text-slate-700"
                >
                  <span className="text-[10.5px] font-extrabold text-blue-600">
                    {seasonName ?? "이번 시즌"} · 참전 {seasonCrewCount}개 크루
                  </span>
                  <span>
                    총 누적 <b className="text-blue-600">{formatKm(entry.seasonTotalKm)}km</b>
                  </span>
                  <span>1인 평균 {formatKm(entry.seasonAvgPerMemberKm ?? 0)}km</span>
                  {entry.seasonRank !== null ? <span>{entry.seasonRank}위</span> : null}
                </div>
              ) : null}

              {hideApply || (viewer?.loggedIn && viewer.myCrewId === entry.id) ? null : (
                <div>
                  {viewer?.loggedIn ? (
                    <CrewApplyBox
                      entryId={entry.id}
                      crewName={entry.name}
                      canApply={(viewer.memberStatus ?? "approved") === "approved"}
                      accepting={accepting}
                    />
                  ) : (
                    <p className="text-[12px] text-slate-500">크루 코드만 받으면 바로 합류 — 크루장에게 코드를 요청하세요.</p>
                  )}
                </div>
              )}
            </div>

            {/* 하단 버튼 — 닫기 / 크루 페이지 보기 → */}
            <div className="flex gap-2 border-t border-sky-100 px-5 py-3.5">
              <button
                type="button"
                data-testid="crew-intro-close"
                onClick={onClose}
                aria-label="닫기"
                className="btn-ghost flex-1 !py-2.5 !text-[13px]"
              >
                닫기
              </button>
              <Link
                href={`/crews/${entry.id}`}
                onClick={() => {
                  if (onPageLinkClick) onPageLinkClick();
                  else onClose();
                }}
                data-testid="crew-intro-page-link"
                className="btn-primary flex-1 !py-2.5 !text-[13px]"
              >
                크루 페이지 보기 →
              </Link>
            </div>
          </div>

          {/* 뒷면 — 누른 크루 커버 사진 1장만 모달 전체에 크게 (사진 탭으로도 앞면 복귀 · 소개·지표 등 다른 내용은 보이지 않는다) */}
          <div
            data-testid="crew-detail-back"
            inert={!photoFlipped}
            aria-hidden={!photoFlipped}
            onClick={(e) => {
              const target = e.target as HTMLElement | null;
              if (target && target.closest('button, a, input, [data-no-flip]')) return;
              setPhotoFlipCrewId(null);
            }}
            className={`absolute inset-0 overflow-hidden rounded-3xl bg-slate-900 [-webkit-backface-visibility:hidden] [backface-visibility:hidden] [transform:rotateY(180deg)] ${
              photoFlipped ? "cursor-pointer" : "pointer-events-none"
            }`}
          >
            <CrewCardFlipBack
              crewId={entry.id}
              coverUrl={coverUrl}
              crewName={entry.name}
              canManage={canManage}
              onCoverChange={(url) => setCoverOverride(url)}
              testIdPrefix="crew-detail"
              emptyTitle="등록된 커버 사진이 없어요"
              emptyHint={
                canManage
                  ? "아래 [📷 사진 넣기]로 크루 단체사진을 올리면 카드 앞면 배경과 뒷면에 크게 보입니다."
                  : "크루 단체사진을 올리면 카드 뒷면에 크게 보입니다."
              }
            />
            <button
              type="button"
              data-testid="crew-detail-flip-back-button"
              aria-label="앞면으로 돌아가기"
              title="앞면으로 돌아가기"
              onClick={(e) => {
                e.stopPropagation();
                setPhotoFlipCrewId(null);
              }}
              className="absolute top-3 right-3 z-20 inline-flex h-8 w-8 shrink-0 aspect-square items-center justify-center rounded-full border border-white/30 bg-slate-900/45 text-white shadow-[0_6px_16px_-10px_rgba(15,23,42,0.75)] backdrop-blur-sm transition hover:bg-slate-900/65 active:scale-95"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 12a9 9 0 1 0 2.64-6.36" />
                <path d="M3 21v-6h6" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** 크루 소개 모달 하단 — 로그인한 회원이 바로 가입 신청 (크루장·운영진 승인 대기) */
function CrewApplyBox({
  entryId,
  crewName,
  canApply,
  accepting,
}: {
  entryId: string;
  crewName: string;
  canApply: boolean;
  accepting: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function apply() {
    if (!accepting) return;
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
    <div data-testid="crew-apply-box" data-accepting={accepting ? "true" : "false"}>
      <p className="text-[12px] text-slate-500">
        {accepting
          ? "가입 신청을 보내면 크루장·운영진이 확인 후 승인해 드려요."
          : "현재 신규 크루원을 모집하지 않는 크루입니다."}
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {msg?.type === "ok" ? (
          <div className="w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[12.5px] font-bold text-emerald-700" data-testid="crew-apply-message">
            {msg.text}
          </div>
        ) : (
          <button
            type="button"
            data-testid={`crew-apply-btn-${entryId}`}
            disabled={busy || !canApply || !accepting}
            onClick={() => void apply()}
            className="btn-primary w-full !py-2.5 !text-[13px] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {busy
              ? "신청 중…"
              : !accepting
                ? "현재 모집 마감"
                : canApply
                  ? "이 크루에 가입 신청하기"
                  : "가입 승인 후 신청 가능"}
          </button>
        )}
      </div>
      {msg?.type === "err" ? (
        <p className="mt-2 text-[12px] font-semibold text-rose-600" data-testid="crew-apply-message">
          {msg.text}
        </p>
      ) : null}
    </div>
  );
}

