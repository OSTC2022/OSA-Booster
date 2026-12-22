import type { CSSProperties } from "react";

/** 크루 원형 대표 사진 — 이미지가 없으면 크루 대표 색상 + 이니셜 아바타 */
export function CrewAvatar({
  name,
  color,
  avatarUrl,
  size = 56,
  ring = true,
}: {
  name: string;
  color: string;
  avatarUrl?: string | null;
  size?: number;
  ring?: boolean;
}) {
  const initials = name.replace(/\s+/g, "").slice(0, 2) || "C";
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
    background: avatarUrl ? "#e0f2fe" : `linear-gradient(135deg, ${color}, #2563eb)`,
  };
  return (
    <span
      className={`relative inline-flex aspect-square shrink-0 items-center justify-center overflow-hidden rounded-full align-top ${
        ring ? "ring-2 ring-white shadow-[0_8px_20px_-10px_rgba(37,99,235,0.65)]" : ""
      }`}
      style={style}
      data-testid="crew-avatar"
    >
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={avatarUrl}
          src={avatarUrl}
          alt={`${name} 대표 사진`}
          className="block aspect-square h-full w-full shrink-0 object-cover object-center"
        />
      ) : (
        <span
          className="select-none font-extrabold tracking-tight text-white"
          style={{ fontSize: Math.max(11, Math.round(size * 0.36)) }}
          aria-hidden="true"
        >
          {initials}
        </span>
      )}
    </span>
  );
}
