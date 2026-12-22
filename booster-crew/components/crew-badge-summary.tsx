"use client";

import { useState } from "react";
import { createPortal } from "react-dom";

import { BadgeNameTooltip, useBadgeTooltip } from "@/components/badge-tooltip";
import { BadgeEmblem } from "@/components/badge-emblem";
import { CrewBadgeBoard } from "@/components/crew-badge-board";
import { CrewModal } from "@/components/crew-modal";
import {
  countEarnedCrewBadges,
  pickTopEarnedCrewBadges,
  type CrewBadgeResult,
} from "@/lib/crew-badges";

/**
 * MY CREW 카드 · 크루방 히어로 카드용 크루 뱃지 요약 (기본 접힘)
 *  · 대표 획득 크루 뱃지 최대 3개 — 메탈릭 엠블럼 아이콘만 나열(이름 텍스트·카운터 헤더 없음)
 *  · PC 마우스 호버 · 모바일 터치/클릭 시 해당 아이콘 위 말풍선 툴봇으로 뱃지 이름 표시
 *    (바깥 클릭 · 다른 뱃지 탭 · Escape 시 닫힘, body 포털이라 카드 overflow-hidden 에 잘리지 않음)
 *  · +N 버튼을 누르면 31종 전체 보드 모달이 열린다 (렌더는 body 포털)
 */
export function CrewBadgeSummary({
  badges,
  testId = "crew-badge-summary",
  max = 3,
  className = "",
  pickedIds,
}: {
  badges: CrewBadgeResult[];
  testId?: string;
  max?: number;
  className?: string;
  /** MY CREW 카드 꾸미기에서 고른 대표 크루 뱃지 id (획득한 것만, 최대 3개) — 나머지는 자동 상위 등급으로 채움 */
  pickedIds?: string[];
}) {
  const [open, setOpen] = useState(false);
  const { tip, showTip, hideHover, closeTip } = useBadgeTooltip();
  const total = countEarnedCrewBadges(badges);
  const earned = badges.filter((b) => b.earned);
  const picked = (pickedIds ?? [])
    .map((id) => earned.find((b) => b.id === id))
    .filter((b): b is CrewBadgeResult => Boolean(b));
  const pickedSet = new Set(picked.map((b) => b.id));
  const top = [
    ...picked,
    ...pickTopEarnedCrewBadges(badges, max).filter((b) => !pickedSet.has(b.id)),
  ].slice(0, max);
  const rest = total - top.length;

  return (
    <div data-testid={testId} data-earned-count={total} data-total-count={badges.length} className={className}>
      <div className="flex flex-wrap items-center gap-1">
        {top.length > 0 ? (
          top.map((b) => (
            <button
              key={b.id}
              type="button"
              data-testid={`${testId}-badge-${b.id}`}
              data-tier={b.tier}
              aria-label={b.name}
              onPointerEnter={(e) => {
                if (e.pointerType !== "mouse") return;
                if (tip?.pinned) return;
                showTip(b.id, b.name, e.currentTarget, false);
              }}
              onPointerLeave={(e) => {
                if (e.pointerType !== "mouse") return;
                hideHover(b.id);
              }}
              onClick={(e) => {
                e.stopPropagation();
                const btn = e.currentTarget;
                if (tip && tip.id === b.id) {
                  if (tip.pinned) {
                    closeTip();
                    return;
                  }
                  showTip(b.id, b.name, btn, true);
                  return;
                }
                showTip(b.id, b.name, btn, true);
              }}
              className="inline-flex h-8 w-8 shrink-0 aspect-square items-center justify-center rounded-full p-0 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 active:scale-95"
            >
              <BadgeEmblem badge={b} earned size={26} />
            </button>
          ))
        ) : (
          <span className="text-[10.5px] font-bold text-slate-400">아직 획득한 크루 뱃지가 없어요</span>
        )}
        {/* MY CARD 와 같은 기준 — 남는 크루 뱃지가 0개여도 `+0` 원형 버튼을 항상 보여주고 누르면 31종 전체 보드가 열린다 */}
        <button
          type="button"
          data-testid={`${testId}-more`}
          data-remaining={rest}
          aria-label={rest > 0 ? `크루 뱃지 ${rest}개 더 보기` : "크루 뱃지 전체 보기"}
          onClick={() => setOpen(true)}
          className={`flex h-7 w-7 shrink-0 aspect-square items-center justify-center rounded-full border border-slate-200 bg-slate-50 p-0 text-[10.5px] leading-none font-extrabold transition-colors hover:border-blue-300 hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${
            rest > 0 ? "text-slate-500" : "text-slate-400"
          }`}
        >
          +{rest}
        </button>
      </div>

      <BadgeNameTooltip tip={tip} testId={`${testId}-badge-tip`} />

      {open && typeof document !== "undefined"
        ? createPortal(
            <CrewModal
              open={open}
              onOpenChange={setOpen}
              title="크루 뱃지 컬렉션"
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
