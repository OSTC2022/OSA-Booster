"use client";

import { BadgeEmblem } from "@/components/badge-emblem";
import type { MemberBadgeResult } from "@/lib/badges";
import {
  CARD_FRAMES,
  CARD_MAX_PICKED_BADGES,
  CARD_PB_TONES,
  CARD_TOP_COLORS,
  cardFrameClass,
  cardTierLockLabel,
  isCardTierUnlocked,
  type CardUnlockStats,
  type MemberCardCustomization,
} from "@/lib/card-custom";

/**
 * /account — ✨ 카드 꾸미기 (심플·차분·포인트 요소만)
 *  · 뱃지 획득 수 / 이번 달 거리 / Sub-3 에 따라 해금되는 옵션만 선택 가능
 *  · 잠긴 옵션은 🔒 + 1줄 조건("뱃지 15개 또는 월 100km 달성 시 해금") 표시
 *  · 선택 즉시 onChange → 상단 MY CARD 실시간 미리보기 반영, [꾸미기 저장]으로 DB 저장
 */
export function CardCustomizer({
  value,
  onChange,
  onSave,
  saving,
  savedMsg,
  errorMsg,
  stats,
  badges,
  embedded = false,
}: {
  value: MemberCardCustomization;
  onChange: (next: MemberCardCustomization) => void;
  onSave: () => void;
  saving: boolean;
  savedMsg: string | null;
  errorMsg: string | null;
  stats: CardUnlockStats;
  badges: MemberBadgeResult[];
  /** true 면 MY CARD ⚙ 설정 모달 안에 카드 패널 테두리·제목 없이 삽입 */
  embedded?: boolean;
}) {
  const earnedBadges = badges.filter((b) => b.earned);
  const pickedIds = value.badgeIds.filter((id) => earnedBadges.some((b) => b.id === id));
  const pickFull = pickedIds.length >= CARD_MAX_PICKED_BADGES;

  function toggleBadge(id: string) {
    if (pickedIds.includes(id)) {
      onChange({ ...value, badgeIds: pickedIds.filter((x) => x !== id) });
      return;
    }
    if (pickFull) return;
    onChange({ ...value, badgeIds: [...pickedIds, id] });
  }

  const statsLabel = `🏅 획득 뱃지 ${stats.earnedBadges}개 · 이번 달 ${Math.round(stats.monthKm * 10) / 10}km${stats.hasSub3 ? " · Sub-3" : ""}`;

  const Wrapper = embedded ? "div" : "section";
  return (
    <Wrapper className={embedded ? "" : "panel p-4 sm:p-5"} data-testid="card-customizer">
      {embedded ? null : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-extrabold text-slate-900">✨ 카드 꾸미기</h2>
            <span
              data-testid="card-style-stats"
              className="rounded-full bg-sky-50 px-2.5 py-1 text-[10.5px] font-bold text-slate-600 ring-1 ring-sky-100"
            >
              {statsLabel}
            </span>
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
            뱃지를 모을수록 색상·테두리·배너 옵션이 열려요. 고르는 즉시 위 <b className="text-slate-700">MY CARD</b>에 미리
            보이고, [꾸미기 저장]을 누르면 홈·프로필 카드에 반영됩니다.
          </p>
        </>
      )}

      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-2" data-testid="card-style-stats">
          <span className="text-[11.5px] font-extrabold text-slate-700">✨ 카드 꾸미기</span>
          <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[10.5px] font-bold text-slate-600 ring-1 ring-sky-100">
            {statsLabel}
          </span>
        </div>
      ) : null}


      {/* 1) 포인트 색상 · 상단 바 */}
      <div className="mt-3.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11.5px] font-extrabold text-slate-700">🎨 포인트 색상 · 상단 바</span>
          <span className="text-[10.5px] font-semibold text-slate-400">
            {CARD_TOP_COLORS.find((o) => o.id === value.topColor)?.label ?? "기본 블루"}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="포인트 색상">
          {CARD_TOP_COLORS.map((o) => {
            const unlocked = isCardTierUnlocked(o.tier, stats);
            const active = value.topColor === o.id;
            return (
              <button
                key={o.id}
                type="button"
                data-testid={`card-topcolor-${o.id}`}
                data-locked={unlocked ? "false" : "true"}
                data-selected={active ? "true" : "false"}
                aria-pressed={active}
                disabled={!unlocked}
                title={unlocked ? o.label : cardTierLockLabel(o.tier)}
                onClick={() => onChange({ ...value, topColor: o.id })}
                className={`rounded-xl border px-2 py-2 text-left transition-colors ${
                  active
                    ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                    : unlocked
                      ? "border-sky-100 bg-white hover:border-blue-300"
                      : "cursor-not-allowed border-slate-100 bg-slate-50/70"
                }`}
              >
                <span
                  className={`block h-5 w-full rounded-md ${unlocked ? "" : "opacity-35 grayscale"}`}
                  style={{ background: o.gradient }}
                  aria-hidden="true"
                />
                <span
                  className={`mt-1 flex items-center justify-between gap-1 text-[10.5px] leading-tight font-extrabold ${
                    active ? "text-blue-700" : unlocked ? "text-slate-700" : "text-slate-400"
                  }`}
                >
                  <span className="truncate">
                    {unlocked ? "" : "🔒 "}
                    {o.label}
                  </span>
                  {active ? <span aria-hidden="true">✓</span> : null}
                </span>
                {!unlocked ? (
                  <span className="mt-0.5 block text-[9px] leading-tight font-semibold text-slate-400">
                    {cardTierLockLabel(o.tier)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2) 카드 테두리 / 글로우 */}
      <div className="mt-3.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11.5px] font-extrabold text-slate-700">🖼️ 카드 테두리 · 글로우</span>
          <span className="text-[10.5px] font-semibold text-slate-400">
            {CARD_FRAMES.find((o) => o.id === value.frame)?.label ?? "심플"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="카드 테두리">
          {CARD_FRAMES.map((o) => {
            const unlocked = isCardTierUnlocked(o.tier, stats);
            const active = value.frame === o.id;
            return (
              <button
                key={o.id}
                type="button"
                data-testid={`card-frame-${o.id}`}
                data-locked={unlocked ? "false" : "true"}
                data-selected={active ? "true" : "false"}
                aria-pressed={active}
                disabled={!unlocked}
                title={unlocked ? o.desc : cardTierLockLabel(o.tier)}
                onClick={() => onChange({ ...value, frame: o.id })}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                    : unlocked
                      ? "border-sky-100 bg-white hover:border-blue-300"
                      : "cursor-not-allowed border-slate-100 bg-slate-50/70"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`block h-9 w-12 shrink-0 rounded-lg border bg-white ${cardFrameClass(o.id)} ${
                    unlocked ? "" : "opacity-40 grayscale"
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={`flex items-center gap-1 text-[11px] leading-tight font-extrabold ${
                      active ? "text-blue-700" : unlocked ? "text-slate-800" : "text-slate-400"
                    }`}
                  >
                    <span className="truncate">
                      {unlocked ? "" : "🔒 "}
                      {o.label}
                    </span>
                    {active ? <span aria-hidden="true">✓</span> : null}
                  </span>
                  <span className="mt-0.5 block text-[9.5px] leading-tight font-semibold text-slate-400">
                    {unlocked ? o.desc : cardTierLockLabel(o.tier)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3) 대표 PB 배너 톤 */}
      <div className="mt-3.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11.5px] font-extrabold text-slate-700">🏅 대표 PB 배너 톤</span>
          <span className="text-[10.5px] font-semibold text-slate-400">
            {CARD_PB_TONES.find((o) => o.id === value.pbTone)?.label ?? "클래식 블루"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="대표 PB 배너 톤">
          {CARD_PB_TONES.map((o) => {
            const unlocked = isCardTierUnlocked(o.tier, stats);
            const active = value.pbTone === o.id;
            return (
              <button
                key={o.id}
                type="button"
                data-testid={`card-pb-tone-${o.id}`}
                data-locked={unlocked ? "false" : "true"}
                data-selected={active ? "true" : "false"}
                aria-pressed={active}
                disabled={!unlocked}
                title={unlocked ? o.desc : cardTierLockLabel(o.tier)}
                onClick={() => onChange({ ...value, pbTone: o.id })}
                className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                    : unlocked
                      ? "border-sky-100 bg-white hover:border-blue-300"
                      : "cursor-not-allowed border-slate-100 bg-slate-50/70"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-full items-center justify-center rounded-md text-[9.5px] font-extrabold tracking-wide text-white ${
                    unlocked ? "" : "opacity-40 grayscale"
                  }`}
                  style={{ background: o.previewGradient }}
                >
                  PB
                </span>
                <span
                  className={`mt-1 flex items-center justify-between gap-1 text-[11px] leading-tight font-extrabold ${
                    active ? "text-blue-700" : unlocked ? "text-slate-800" : "text-slate-400"
                  }`}
                >
                  <span className="truncate">
                    {unlocked ? "" : "🔒 "}
                    {o.label}
                  </span>
                  {active ? <span aria-hidden="true">✓</span> : null}
                </span>
                <span className="mt-0.5 block text-[9.5px] leading-tight font-semibold text-slate-400">
                  {unlocked ? o.desc : cardTierLockLabel(o.tier)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4) MY CARD 대표 뱃지 선택 (최대 3개) */}
      <div className="mt-3.5">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
          <span className="text-[11.5px] font-extrabold text-slate-700">🏅 MY CARD 대표 뱃지 선택</span>
          <span className="text-[10.5px] font-semibold text-slate-400">
            {pickedIds.length}/{CARD_MAX_PICKED_BADGES} 선택 · 안 하면 상위 3개 자동
          </span>
        </div>
        {earnedBadges.length === 0 ? (
          <p className="rounded-xl border border-dashed border-sky-200 bg-sky-50/40 px-3 py-3 text-center text-[11.5px] font-semibold text-slate-500">
            아직 획득한 뱃지가 없어요. 첫 뱃지를 얻으면 대표 뱃지를 고를 수 있어요.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="대표 뱃지 선택">
            {earnedBadges.map((b) => {
              const active = pickedIds.includes(b.id);
              const disabled = !active && pickFull;
              return (
                <button
                  key={b.id}
                  type="button"
                  data-testid={`card-badge-pick-${b.id}`}
                  data-selected={active ? "true" : "false"}
                  aria-pressed={active}
                  disabled={disabled}
                  onClick={() => toggleBadge(b.id)}
                  className={`inline-flex items-center gap-1 rounded-full border py-0.5 pr-2 pl-1 text-[10.5px] font-extrabold transition-colors ${
                    active
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : disabled
                        ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
                        : "border-sky-100 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
                  }`}
                  title={`${b.name} · ${b.requirement}`}
                >
                  <BadgeEmblem badge={b} earned size={18} />
                  {b.name}
                  {active ? <span aria-hidden="true">✓</span> : null}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {errorMsg ? (
        <p
          data-testid="card-style-err"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-600"
        >
          {errorMsg}
        </p>
      ) : null}
      {savedMsg ? (
        <p
          data-testid="card-style-msg"
          className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11.5px] font-semibold text-emerald-700"
        >
          {savedMsg}
        </p>
      ) : null}

      <div className="mt-3 flex items-center justify-end gap-2">
        <span className="text-[10.5px] text-slate-400">잠긴 옵션은 조건을 달성하면 자동으로 열려요</span>
        <button
          type="button"
          data-testid="card-style-save"
          disabled={saving}
          onClick={onSave}
          className="btn-primary shrink-0 !px-3.5 !py-2 !text-[12px]"
        >
          {saving ? "저장 중…" : "꾸미기 저장"}
        </button>
      </div>
    </Wrapper>
  );
}
