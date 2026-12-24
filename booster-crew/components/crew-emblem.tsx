import type { CSSProperties } from "react";

import { CrewAvatar } from "@/components/crew-avatar";
import { getCrewEmblemStyle, type CrewEmblemVisualId } from "@/lib/crew-emblem-frames";

/**
 * 크루 원형 엠블럼 — 대표 사진(CrewAvatar)을 감싸는 원형 링(테두리) 공용 컴포넌트
 *  · 광장 원형 그리드 · 크루 상세 모달 · MY CREW 홈 카드 · 크루방 히어로 · /crew 미리보기가 모두 이 컴포넌트로
 *    같은 테두리 프리셋(lib/crew-emblem-frames.ts)을 그린다.
 *  · 링 두께·간격은 아바타 크기에 비례: 74px → 3px+2px = 바깥 84px (광장 타일 기존 정원과 동일)
 *  · ring=false 면 링 없이 CrewAvatar 만 (테두리 없이 쓰는 곳)
 */
export function CrewEmblem({
  name,
  color,
  avatarUrl,
  visualId,
  size = 74,
  ring = true,
  className = "",
  outerTestId,
  innerTestId,
  ariaHidden,
}: {
  name: string;
  color: string;
  avatarUrl?: string | null;
  /** 해석된 테두리 스타일 id (프리셋 또는 auto-gold / auto-blue) */
  visualId?: CrewEmblemVisualId | string | null;
  /** CrewAvatar 지름(px) */
  size?: number;
  ring?: boolean;
  className?: string;
  outerTestId?: string;
  innerTestId?: string;
  ariaHidden?: boolean;
}) {
  if (!ring) {
    return <CrewAvatar name={name} color={color} avatarUrl={avatarUrl} size={size} ring={false} />;
  }
  const pad = Math.max(2, Math.round(size / 24)); // 74 → 3
  const gap = Math.max(2, Math.round(size / 37)); // 74 → 2
  const outer = size + 2 * (pad + gap);
  const style = getCrewEmblemStyle(visualId);
  const outerStyle: CSSProperties = {
    width: outer,
    height: outer,
    minWidth: outer,
    minHeight: outer,
    maxWidth: outer,
    maxHeight: outer,
    aspectRatio: "1 / 1",
    padding: pad,
    background: style.ringBackground,
    boxShadow: style.ringShadow,
  };
  return (
    <span
      data-testid={outerTestId}
      data-frame={visualId ?? "default"}
      aria-hidden={ariaHidden ? "true" : undefined}
      className={`relative inline-flex aspect-square shrink-0 items-center justify-center rounded-full align-top ${className}`}
      style={outerStyle}
    >
      <span
        data-testid={innerTestId}
        className="flex h-full w-full aspect-square shrink-0 items-center justify-center rounded-full bg-white"
        style={{ padding: gap }}
      >
        <CrewAvatar name={name} color={color} avatarUrl={avatarUrl} size={size} ring={false} />
      </span>
    </span>
  );
}
