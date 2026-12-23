import type { CSSProperties } from "react";

/** 회원 원형 프로필 사진 — 사진이 없으면 블루 그라데이션 + 이름 첫 글자 이니셜 아바타 */
export function MemberAvatar({
  name,
  avatarUrl,
  size = 36,
  ring = true,
  className = "",
  testId,
  hideName = false,
}: {
  name: string;
  avatarUrl?: string | null;
  size?: number;
  ring?: boolean;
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
  return (
    <span
      className={`relative inline-flex aspect-square shrink-0 items-center justify-center overflow-hidden rounded-full align-top ${
        ring ? "ring-2 ring-white shadow-[0_6px_16px_-8px_rgba(37,99,235,0.65)]" : ""
      } ${className}`}
      style={style}
      data-testid={testId ?? "member-avatar"}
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
}
