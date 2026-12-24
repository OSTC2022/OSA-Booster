import type { CSSProperties } from "react";

import { getAvatarFrame, getAvatarFrameStyle, normalizeAvatarFrameId } from "@/lib/avatar-frames";

/**
 * 회원 원형 프로필 사진 — 사진이 없으면 블루 그라데이션 + 이름 첫 글자 이니셜 아바타
 *  · frame: 개인 원형 프로필 테두리 프리셋 id (lib/avatar-frames.ts)
 *      - 없음/undefined/'default' → 기존 기본 화이트 링 (깔끔한 기본 링 유지)
 *      - 그 외 프리셋 → 아바타 바깥에 그라데이션 링(두께·간격은 크기에 비례)을 그린다
 */
export function MemberAvatar({
  name,
  avatarUrl,
  size = 36,
  ring = true,
  frame,
  className = "",
  testId,
  hideName = false,
}: {
  name: string;
  avatarUrl?: string | null;
  size?: number;
  ring?: boolean;
  /** 개인 원형 프로필 테두리 프리셋 id (lib/avatar-frames.ts). 생략/'default' 면 기본 링 */
  frame?: string | null;
  className?: string;
  testId?: string;
  /** 크루원 정보 공개 범위 '아바타만' — 사진 alt 에 이름을 넣지 않는다 */
  hideName?: boolean;
}) {
  const initial = (name.trim().slice(0, 1) || "R").toUpperCase();
  // 정원 고정 — 어떤 flex/grid 압박·인라인 줄상자에서도 |width - height| = 0px 보장
  const style: CSSProperties = {
    width: size,
    height: size,
    minWidth: size,
    minHeight: size,
    maxWidth: size,
    maxHeight: size,
    flexShrink: 0,
    aspectRatio: "1 / 1",
    background: avatarUrl ? "#e0f2fe" : "linear-gradient(135deg, #3b82f6, #38bdf8)",
  };
  const frameId = normalizeAvatarFrameId(frame);
  // 프리셋 테두리가 있으면 ring=false 여도 테두리를 그린다 (테두리가 기본 링을 대신함)
  const framed = frameId !== "default";

  const avatar = (
    <span
      className={`relative inline-flex aspect-square shrink-0 items-center justify-center overflow-hidden rounded-full align-top ${
        ring && !framed ? "ring-2 ring-white shadow-[0_6px_16px_-8px_rgba(37,99,235,0.65)]" : ""
      }`}
      style={style}
      data-testid={framed ? (testId ? `${testId}-inner` : undefined) : (testId ?? "member-avatar")}
      data-avatar-frame={frameId}
    >
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={avatarUrl}
          src={avatarUrl}
          alt={hideName ? "" : `${name} 프로필 사진`}
          className="block aspect-square h-full w-full shrink-0 object-cover object-center"
        />
      ) : (
        <span
          className="select-none font-extrabold tracking-tight text-white"
          style={{ fontSize: Math.max(10, Math.round(size * 0.42)) }}
          aria-hidden="true"
        >
          {initial}
        </span>
      )}
    </span>
  );

  if (!framed) return avatar;

  // 개인 원형 테두리 — 크루 엠블럼(CrewEmblem)과 같은 방식: 바깥 링(그라데이션) + 흰 간격 + 아바타
  const pad = Math.max(2, Math.round(size / 24));
  const gap = Math.max(2, Math.round(size / 37));
  const outer = size + 2 * (pad + gap);
  const frameStyle = getAvatarFrameStyle(getAvatarFrame(frameId).id);
  const outerStyle: CSSProperties = {
    width: outer,
    height: outer,
    minWidth: outer,
    minHeight: outer,
    maxWidth: outer,
    maxHeight: outer,
    flexShrink: 0,
    aspectRatio: "1 / 1",
    padding: pad,
    background: frameStyle.ringBackground,
    boxShadow: frameStyle.ringShadow,
  };
  return (
    <span
      className={`relative inline-flex aspect-square shrink-0 items-center justify-center rounded-full align-top ${className}`}
      style={outerStyle}
      data-testid={testId ?? "member-avatar"}
      data-avatar-frame={frameId}
      data-avatar-frame-outer="true"
    >
      <span
        className="flex h-full w-full aspect-square shrink-0 items-center justify-center rounded-full bg-white"
        style={{ padding: gap }}
      >
        {avatar}
      </span>
    </span>
  );
}
