"use client";

import { useState } from "react";
import { createPortal } from "react-dom";

import { BadgeEmblem, TIER_CHIP_CLASS } from "@/components/badge-emblem";
import { CrewBadgeBoard } from "@/components/crew-badge-board";
import { CrewModal } from "@/components/crew-modal";
import { BADGE_TIERS } from "@/lib/badges";
import {
  countEarnedCrewBadges,
  pickTopEarnedCrewBadges,
  type CrewBadgeResult,
} from "@/lib/crew-badges";

/**
 * MY CREW 카드 · 크루방 히어로 카드용 크루 뱃지 요약 (기본 접힘)
 *  · 대표 획득 크루 뱃지 최대 3개 + +N 버튼 + 전체 보기 ›
 *  · +N · 전체 보기 › 를 누르면 31종 전체 보드 모달이 열린다 (렌더는 body 포털 — 3D 플립 카드 안에서도 잘림 없음)
 */
export function CrewBadgeSummary({
  badges,
  testId = "crew-badge-summary",
  max = 3,
  className = "",
}: {
  badges: CrewBadgeResult[];
  testId?: string;
  max?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const total = countEarnedCrewBadges(badges);
  const top = pickTopEarnedCrewBadges(badges, max);
  const rest = total - top.length;

  return (
    <div data-testid={testId} data-earned-count={total} data-total-count={badges.length} className={className}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-extrabold text-slate-500">
          🎖️ 크루 뱃지 <b className="text-blue-700">{total}</b> / {badges.length}
        </span>
        <button
          type="button"
          data-testid={`${testId}-view-all`}
          onClick={() => setOpen(true)}
          className="shrink-0 rounded text-[10.5px] font-extrabold text-blue-600 transition-colors hover:text-blue-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
        >
          전체 보기 ›
        </button>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {top.length > 0 ? (
          top.map((b) => (
            <span
              key={b.id}
              data-testid={`${testId}-badge-${b.id}`}
              data-tier={b.tier}
              title={`${b.name} · ${BADGE_TIERS[b.tier].label} — ${b.requirement}`}
              className={`inline-flex items-center gap-1 rounded-full border py-0.5 pr-2 pl-1 text-[10px] font-extrabold sm:text-[10.5px] ${
                TIER_CHIP_CLASS[b.tier]
              }`}
            >
              <BadgeEmblem badge={b} earned size={18} />
              {b.name}
            </span>
          ))
        ) : (
          <span className="text-[10.5px] font-bold text-slate-400">아직 획득한 크루 뱃지가 없어요</span>
        )}
        {rest > 0 ? (
          <button
            type="button"
            data-testid={`${testId}-more`}
            aria-label={`크루 뱃지 ${rest}개 더 보기`}
            onClick={() => setOpen(true)}
            className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 transition-colors hover:border-blue-300 hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          >
            +{rest}
          </button>
        ) : null}
      </div>

      {open && typeof document !== "undefined"
        ? createPortal(
            <CrewModal
              open={open}
              onOpenChange={setOpen}
              title="🎖️ 크루 뱃지 컬렉션"
              description="크루 실데이터로 자동 판정되는 단체 뱃지입니다. 뱃지를 누르면 조건과 진행 상황을 볼 수 있어요."
              maxWidthClass="max-w-xl"
              footer={
                <button
                  type="button"
                  className="btn-ghost !px-3.5 !py-2 !text-[12px]"
                  onClick={() => setOpen(false)}
                >
                  닫기
                </button>
              }
            >
              <div data-testid={`${testId}-modal`}>
                <CrewBadgeBoard badges={badges} embedded detailAsModal={false} />
              </div>
            </CrewModal>,
            document.body,
          )
        : null}
    </div>
  );
}
