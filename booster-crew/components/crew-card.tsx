"use client";

import Link from "next/link";
import type { AnchorHTMLAttributes, CSSProperties, HTMLAttributes, ReactNode } from "react";

import { CrewEmblem } from "@/components/crew-emblem";
import { CrewDdayPill } from "@/components/crew-dday-pill";
import { CREW_BADGE_TONES, crewAchievementGlow } from "@/components/crew-card-utils";
import { MemberAvatar } from "@/components/member-avatar";
import { IconArrowRight } from "@/components/crewone-icons";
import { InstagramIconButton } from "@/components/instagram-link";
import { getCrewMileageTheme } from "@/lib/crew-mileage-themes";
import { resolveCrewEmblemDisplay } from "@/lib/crew-emblem-frames";
import type { CrewBadge, CrewDirectoryEntry } from "@/lib/crew-directory";
import { formatKm } from "@/lib/format";

/** Sub-3 주자 보유 프리미엄 배지 */
export function Sub3Badge({ count, compact = false }: { count: number; compact?: boolean }) {
  return (
    <span
      data-testid="crew-sub3-badge"
      title="풀코스 3시간 이내(Sub-3) 주자가 함께 달리는 크루"
      className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 font-extrabold text-white shadow-[0_6px_16px_-6px_rgba(249,115,22,0.7)] ${
        compact ? "px-2 py-0.5 text-[10.5px]" : "px-3 py-1 text-[12px]"
      }`}
    >
      Sub-3 주자 {count}명 보유
    </span>
  );
}

/**
 * 마일리지 창(박스) — 크루가 고른 마일리지 색상 테마(lib/crew-mileage-themes.ts)의
 * 배경·테두리·그림자를 MY CREW 홈 · 크루방 히어로 · /crew 미리보기 · 광장 상세 모달 · ⚙ 미리보기에 공통 적용.
 */
export function MileageThemeBox({
  theme,
  className = "",
  style,
  children,
  href,
  linkTestId,
  ...rest
}: {
  theme?: string | null;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  /** 지정하면 박스 전체가 해당 경로로 이동하는 링크가 된다 (크루방 마일리지 탭 바로가기 · 카드 뒤집기 클릭 예외) */
  href?: string | null;
  linkTestId?: string;
} & Omit<HTMLAttributes<HTMLDivElement>, "children" | "className" | "style">) {
  const t = getCrewMileageTheme(theme);
  const baseStyle: CSSProperties = {
    background: t.boxBackground,
    borderColor: t.boxBorder,
    boxShadow: t.boxShadow,
    ...style,
  };
  if (href) {
    const nextTestId = linkTestId ?? (rest as Record<string, unknown>)["data-testid"] as string | undefined;
    return (
      <Link
        {...(rest as unknown as AnchorHTMLAttributes<HTMLAnchorElement>)}
        href={href}
        data-mileage-box="true"
        data-mileage-link="true"
        data-mileage-theme={t.id}
        data-testid={nextTestId}
        aria-label="마일리지 탭으로 이동"
        title="마일리지 탭으로 이동"
        className={`relative mt-2.5 block cursor-pointer rounded-2xl border px-3.5 py-3 backdrop-blur-sm transition duration-150 hover:brightness-[0.97] active:scale-[0.99] ${className}`}
        style={baseStyle}
      >
        {children}
      </Link>
    );
  }
  return (
    <div
      {...rest}
      data-mileage-box="true"
      data-mileage-theme={t.id}
      className={`relative mt-2.5 rounded-2xl border px-3.5 py-3 backdrop-blur-sm ${className}`}
      style={baseStyle}
    >
      {children}
    </div>
  );
}

/** 이번 달 누적 마일리지 게이지 — 마일리지 창 색상 테마(theme) 적용 */
export function MonthlyMileageGauge({
  km,
  targetKm,
  large = false,
  variant = "default",
  theme = null,
}: {
  km: number;
  targetKm: number;
  large?: boolean;
  /** "simple" — MY CREW·크루방 히어로 카드 하단용 초간결 표기: 마일리지 / 목표 300km 217km 72% / 게이지 바 */
  variant?: "default" | "simple";
  /** 마일리지 창 색상 테마 id (lib/crew-mileage-themes.ts) — 기본 white */
  theme?: string | null;
}) {
  const t = getCrewMileageTheme(theme);
  const pctRaw = targetKm > 0 ? (km / targetKm) * 100 : 0;
  const pct = Math.max(0, Math.min(100, Math.round(pctRaw)));
  const done = targetKm > 0 && km >= targetKm;
  const barStyle: CSSProperties = {
    width: `${km > 0 ? Math.max(pct, 4) : 0}%`,
    background: t.barBackground,
    ...(t.barGlow !== "none" ? { boxShadow: t.barGlow } : {}),
  };
  if (variant === "simple") {
    const numCls = large ? "text-[15px]" : "text-[13px]";
    return (
      <div data-testid="monthly-mileage-gauge" data-mileage-theme={t.id}>
        {/* 1줄 — 마일리지 */}
        <div
          className={`font-semibold ${large ? "text-[13px]" : "text-xs"}`}
          style={{ color: t.labelColor }}
        >
          마일리지
        </div>
        {/* 2줄 — 좌: 목표 300km / 우: 217km 72% */}
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 tabular-nums">
          <span className={`flex items-baseline gap-1 whitespace-nowrap ${numCls}`}>
            <span className="text-xs" style={{ color: t.subColor }}>
              목표
            </span>
            <span className="font-extrabold" style={{ color: t.targetColor }}>
              {formatKm(targetKm)}km
            </span>
          </span>
          <span className={`flex items-baseline gap-1.5 whitespace-nowrap ${numCls}`}>
            <span className="font-extrabold" style={{ color: t.kmColor }}>
              {formatKm(km)}km
            </span>
            <span className="font-extrabold" style={{ color: t.pctColor }}>
              {pct}%
            </span>
          </span>
        </div>
        {/* 3줄 — 게이지 바 */}
        <div
          className={`${large ? "mt-2 h-3" : "mt-1.5 h-2"} w-full overflow-hidden rounded-full`}
          style={{ background: t.trackColor }}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label="이번 달 누적 마일리지"
        >
          <div className="h-full rounded-full transition-[width] duration-500" style={barStyle} />
        </div>
      </div>
    );
  }
  return (
    <div className={large ? "" : "mt-3"} data-testid="monthly-mileage-gauge" data-mileage-theme={t.id}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <span
          className={`font-bold ${large ? "text-[12px]" : "text-[11px]"}`}
          style={{ color: t.labelColor }}
        >
          {large ? "이번 달 크루 누적 마일리지" : "이번 달 누적"}
        </span>
        <span className={`font-extrabold tabular-nums ${large ? "text-[15px]" : "text-[11.5px]"}`}>
          <span style={{ color: t.kmColor }}>{formatKm(km)}km</span>{" "}
          <span style={{ color: t.subColor }}>/ 목표 {formatKm(targetKm)}km</span>
          {done ? (
            <span className="ml-1" style={{ color: t.doneColor }}>
              🎉 달성!
            </span>
          ) : (
            <span className="ml-1" style={{ color: t.pctColor }}>
              {pct}%
            </span>
          )}
        </span>
      </div>
      <div
        className={`${large ? "mt-2 h-3" : "mt-1.5 h-2"} w-full overflow-hidden rounded-full`}
        style={{ background: t.trackColor }}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="이번 달 누적 마일리지"
      >
        <div className="h-full rounded-full transition-[width] duration-500" style={barStyle} />
      </div>
    </div>
  );
}

/** 크루 목표 달성 뱃지 필 */
export function CrewBadgePills({ badges, max }: { badges: CrewBadge[]; max?: number }) {
  if (badges.length === 0) return null;
  const shown = max ? badges.slice(0, max) : badges;
  const rest = max ? badges.length - shown.length : 0;
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5" data-testid="crew-badges">
      {shown.map((b) => (
        <span
          key={b.id}
          title={b.hint}
          data-testid={`crew-badge-${b.id}`}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-extrabold ${CREW_BADGE_TONES[b.tone]}`}
        >
          {b.icon} {b.label}
        </span>
      ))}
      {rest > 0 ? (
        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10.5px] font-bold text-slate-500">
          +{rest}
        </span>
      ) : null}
    </div>
  );
}

/** 크루원 원형 프로필 아바타 겹침 스택 — 크루방 히어로 카드와 동일 스타일 (최대 5명 + +N) */
export function MemberAvatarStack({
  avatars,
  total,
  size = 24,
  max = 5,
  testIdPrefix = "crew-stack",
  hideNames = false,
}: {
  avatars: { id: string; name: string; avatarUrl: string | null; avatarFrame?: string | null }[];
  total: number;
  size?: number;
  max?: number;
  testIdPrefix?: string;
  /** 크루원 정보 공개 범위 '아바타만' — 이름(title·alt) 숱김 */
  hideNames?: boolean;
}) {
  if (avatars.length === 0) return null;
  const shown = avatars.slice(0, max);
  const rest = Math.max(0, total - shown.length);
  return (
    <div
      className="flex items-center"
      data-testid={`${testIdPrefix}-avatar-stack`}
      title={hideNames ? undefined : avatars.map((m) => m.name).join(", ")}
    >
      <div className="flex -space-x-2">
        {shown.map((m, i) => (
          <MemberAvatar
            key={m.id}
            name={m.name}
            avatarUrl={m.avatarUrl}
            frame={m.avatarFrame ?? null}
            size={size}
            testId={`${testIdPrefix}-avatar-${i}`}
            hideName={hideNames}
          />
        ))}
        {rest > 0 ? (
          <span
            className="inline-flex aspect-square shrink-0 items-center justify-center rounded-full bg-slate-100 p-0 text-[9.5px] leading-none font-extrabold text-slate-500 ring-2 ring-white"
            style={{ width: size, height: size, minWidth: size, maxWidth: size, flexShrink: 0, aspectRatio: "1 / 1" }}
          >
            +{rest}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** 프로필 숫자 스탯 — 크루원 + 아바타 겹침 스택 (이번 달 누적은 아래 게이지로 한 번만 표시) */
export function CrewStatsRow({ entry: e, size = "md" }: { entry: CrewDirectoryEntry; size?: "sm" | "md" | "lg" }) {
  const num = size === "lg" ? "text-[18px]" : size === "sm" ? "text-[13px]" : "text-[15px]";
  const lab = size === "lg" ? "text-[11px]" : "text-[10px]";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-testid="crew-stats-row">
      <div className="flex flex-col leading-tight">
        <span className={`${num} font-extrabold tabular-nums text-slate-900`}>{e.memberCount}명</span>
        <span className={`${lab} font-bold text-slate-400`}>크루원</span>
      </div>
      <MemberAvatarStack
        avatars={e.memberAvatars ?? []}
        total={e.memberCount}
        size={size === "lg" ? 26 : size === "sm" ? 20 : 24}
        testIdPrefix="crew-stats"
      />
    </div>
  );
}

/** 홈·광장 크루 카드 — 인스타 프로필형 헤더(대표사진·크루명·숫자 스탯) + 게이지 바 + 뱃지 */
export function CrewCard({
  entry: e,
  windowDays,
  onSelect,
}: {
  entry: CrewDirectoryEntry;
  windowDays: number;
  onSelect: (entry: CrewDirectoryEntry) => void;
}) {
  const glow = crewAchievementGlow(e);
  return (
    <button
      type="button"
      data-testid={`crew-card-${e.id}`}
      data-achieved-glow={glow ?? "false"}
      title={glow ? "목표 마일리지 달성 크루" : undefined}
      onClick={() => onSelect(e)}
      className={`crew-card ${e.borderClass} ${glow ? `crew-card-glow crew-card-glow--${glow}` : ""} group relative overflow-hidden !p-0 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-22px_rgba(37,99,235,0.4)]`}
    >
      <span
        className="absolute inset-x-0 top-0 h-1.5"
        style={{ background: `linear-gradient(90deg, ${e.color}, #3b82f6)` }}
        aria-hidden="true"
      />
      <div className="p-4 pt-5">
        {/* 인스타 프로필형 헤더 — 왼쪽 원형 대표사진 / 오른쪽 크루명 + 숫자 스탯 */}
        <div className="flex items-center gap-3">
          <CrewEmblem
            name={e.name}
            color={e.color}
            avatarUrl={e.avatarUrl}
            visualId={resolveCrewEmblemDisplay({
              stored: e.emblemFrame,
              stats: e.emblemStats,
              highlighted: e.score > 0 && (e.emblemStats.scoreRank ?? 99) <= 3,
              glow: crewAchievementGlow(e),
            }).visualId}
            size={54}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <div className={`min-w-0 flex-1 truncate py-0.5 text-[16.5px] leading-snug font-extrabold text-slate-900 group-hover:text-blue-600 ${e.fontClass}`}>
                {e.name}
              </div>
              <span
                className="shrink-0 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold text-blue-700"
                title={`최근 ${windowDays}일 활동 기준`}
              >
                ⚡ {e.score}
              </span>
            </div>
            <div className="mt-1 truncate text-[11.5px] text-slate-500">{e.tagline ?? "같이 달리는 사람들"}</div>
            {e.dday ? (
              <div className="mt-1.5" data-testid={`crew-card-dday-row-${e.id}`}>
                <CrewDdayPill dday={e.dday} testId={`crew-card-dday-${e.id}`} compact />
              </div>
            ) : null}
            <div className="mt-1.5">
              <CrewStatsRow entry={e} size="sm" />
            </div>
            {e.instagramHandle ? (
              <div className="mt-1.5">
                <InstagramIconButton
                  handle={e.instagramHandle}
                  testId={`crew-card-instagram-${e.id}`}
                  stopPropagation
                />
              </div>
            ) : null}
          </div>
        </div>

        {e.sub3Count > 0 ? (
          <div className="mt-2.5">
            <Sub3Badge count={e.sub3Count} compact />
          </div>
        ) : null}

        {/* 이번 달 누적 러닝 게이지 바 */}
        <MonthlyMileageGauge km={e.monthlyKm} targetKm={e.monthlyTargetKm} />
        <CrewBadgePills badges={e.badges} max={4} />

        <div className="mt-3 flex items-center gap-3 border-t border-sky-100 pt-3 text-[11.5px] text-slate-500">
          <span>
            📍 {e.regionCity ?? e.region}
            {(e.extraRegions ?? []).length > 0 ? ` 외 ${e.extraRegions.length}곳` : ""} · 최근 {windowDays}일{" "}
            <b className="text-slate-800">{formatKm(e.recentKm)}km</b>
          </span>
          <IconArrowRight className="ml-auto h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
        </div>
      </div>
    </button>
  );
}
