import type { BadgeDef, BadgeShape, BadgeSymbol, BadgeTier } from "@/lib/badges";
import { BADGE_TIERS } from "@/lib/badges";

/** 등급 파스텔 칩 (상세 카드·미니 뱃지 칩 공용 — Tailwind 정적 클래스) */
export const TIER_CHIP_CLASS: Record<BadgeTier, string> = {
  bronze: "border-orange-200 bg-orange-50 text-orange-800",
  silver: "border-slate-200 bg-slate-100 text-slate-700",
  gold: "border-amber-200 bg-amber-50 text-amber-800",
  platinum: "border-sky-200 bg-sky-50 text-sky-800",
  legend: "border-fuchsia-300 bg-gradient-to-r from-indigo-50 via-fuchsia-50 to-amber-50 text-fuchsia-800",
};

/** 등급 상세 카드 배경·테두리 (Tailwind 정적 클래스) */
export const TIER_DETAIL_CLASS: Record<BadgeTier, string> = {
  bronze: "border-orange-200 bg-orange-50/60",
  silver: "border-slate-200 bg-slate-50",
  gold: "border-amber-200 bg-amber-50/60",
  platinum: "border-sky-200 bg-sky-50/60",
  legend: "border-fuchsia-200 bg-gradient-to-br from-indigo-50/70 via-fuchsia-50/60 to-amber-50/70",
};

/** 등급 진행률 바 (Tailwind 정적 클래스) */
export const TIER_BAR_CLASS: Record<BadgeTier, string> = {
  bronze: "bg-gradient-to-r from-amber-400 to-orange-500",
  silver: "bg-gradient-to-r from-slate-300 to-slate-500",
  gold: "bg-gradient-to-r from-amber-300 to-yellow-500",
  platinum: "bg-gradient-to-r from-sky-300 to-blue-500",
  legend: "bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400",
};

const SHAPE_PATH: Record<Exclude<BadgeShape, "medal">, string> = {
  shield: "M32 3.6 L56.6 11 V31.4 C56.6 45.2 46.4 55.3 32 60.4 C17.6 55.3 7.4 45.2 7.4 31.4 V11 Z",
  hex: "M32 3.6 L55.2 17 V47 L32 60.4 L8.8 47 V17 Z",
};

type ShapeProps = {
  transform?: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  strokeOpacity?: number;
  strokeLinejoin?: "round" | "miter" | "bevel";
  opacity?: number;
};

function ShapeEl({ shape, ...rest }: { shape: BadgeShape } & ShapeProps) {
  const { transform, fill, stroke, strokeWidth, strokeOpacity, strokeLinejoin, opacity } = rest;
  if (shape === "medal") {
    return (
      <circle
        cx="32"
        cy="32"
        r="27"
        transform={transform}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth !== undefined ? (transform ? strokeWidth * 0.8 : strokeWidth) : undefined}
        strokeOpacity={strokeOpacity}
        opacity={opacity}
      />
    );
  }
  return (
    <path
      d={SHAPE_PATH[shape]}
      transform={transform}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeOpacity={strokeOpacity}
      strokeLinejoin={strokeLinejoin ?? "round"}
      opacity={opacity}
    />
  );
}

const SYMBOL_PATHS: Record<BadgeSymbol, string[]> = {
  flag: ["M6 21 V4", "M6 4.8 h10.5 l-2.4 3.4 2.4 3.4 H6"],
  shoe: [
    "M3 16.8 h18 v-1.9 c-3.7-.4-5.8-1.4-7.7-3.6l-2-2.3-2.5 2.5c.8 2.1-.2 4.1-3.8 4.6Z",
    "M12.6 12.6 l1.8-1.4",
    "M15.2 14.1 l1.8-1.4",
  ],
  road: ["M7.2 21 L10.8 3", "M16.8 21 L13.2 3", "M12 6.4 v2.4", "M12 12 v3.2", "M12 18 v2.4"],
  mountain: ["M2.4 19.5 L9 8.6 L13 14.6 L16 10.2 L21.6 19.5 Z", "M7.2 12.8 l1.8-1.6 1.8 1.6"],
  calendar: ["M4 6.6 h16 v13.8 H4 Z", "M4 10.6 h16", "M8 4 v4", "M16 4 v4", "M8.8 15.6 l2.1 2 4.3-4.6"],
  sun: [
    "M12 8.2 a3.8 3.8 0 1 0 0 7.6 a3.8 3.8 0 1 0 0-7.6",
    "M12 2.6 v2",
    "M12 19.4 v2",
    "M2.6 12 h2",
    "M19.4 12 h2",
    "M5.4 5.4 l1.5 1.5",
    "M17.1 17.1 l1.5 1.5",
    "M18.6 5.4 l-1.5 1.5",
    "M6.9 17.1 l-1.5 1.5",
  ],
  moon: ["M19.4 14.4 A8.2 8.2 0 1 1 9.6 4.6 A6.5 6.5 0 0 0 19.4 14.4 Z"],
  chat: ["M4 5.4 h16 v10.8 H11.2 L6.6 19.8 v-3.6 H4 Z", "M8 9.2 h8", "M8 12.2 h5"],
  users: [
    "M9 11.2 a3.3 3.3 0 1 0 0-6.6 a3.3 3.3 0 0 0 0 6.6",
    "M3.2 19.6 c0-3.3 2.6-5.3 5.8-5.3 s5.8 2 5.8 5.3",
    "M15.6 5.2 a2.9 2.9 0 0 1 0 5.6",
    "M16.8 14.6 c2.5.4 4 2.2 4 5",
  ],
  watch: [
    "M9.2 3.4 h5.6 l.7 3.3 H8.5 Z",
    "M9.2 20.6 h5.6 l.7-3.3 H8.5 Z",
    "M12 6.7 a5.4 5.4 0 1 0 0 10.8 a5.4 5.4 0 1 0 0-10.8",
    "M12 9.6 v3 l2 1.5",
  ],
  medal: [
    "M8.4 3.4 l3 6",
    "M15.6 3.4 l-3 6",
    "M12 21.2 a6.2 6.2 0 1 0 0-12.4 a6.2 6.2 0 1 0 0 12.4",
    "M12 11.6 l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3Z",
  ],
  trophy: [
    "M7 4 h10 v4.4 a5 5 0 0 1-10 0Z",
    "M7 5.4 H4 v1.4 a3 3 0 0 0 3 3",
    "M17 5.4 h3 v1.4 a3 3 0 0 1-3 3",
    "M12 13.4 v3.4",
    "M8.6 20 h6.8",
    "M9.6 16.8 h4.8",
  ],
  bolt: ["M13.2 2.6 L5 13.2 h5.2 L9.6 21.4 L19 10.4 h-5.4 Z"],
  stopwatch: [
    "M12 6.6 a7 7 0 1 0 0 14 a7 7 0 1 0 0-14",
    "M12 10 v4.2 l2.8 1.7",
    "M9.4 3.5 h5.2",
    "M12 3.5 v3.1",
    "M18.4 6.6 l1.6-1.6",
  ],
  spark: ["M12 2.8 l2.3 6.4 6.4 2.3-6.4 2.3L12 21.2l-2.3-6.4L3.3 11.5l6.4-2.3Z"],
};

type EmblemBadge = Pick<BadgeDef, "tier" | "shape" | "symbol" | "mark" | "markSub"> & { id?: string };

/**
 * 메탈릭 뱃지 엠블럼 — 이모지 대신 등급별 금속 그라데이션 방패·육각·원형 메달 SVG.
 *  · 획득: 금속 링 + 안쪽 원판 + 마크/심볼 + 광택(레전드는 오로라 글로우 + 빛 반사 애니메이션)
 *  · 미획득: 실루엣 + 자물쇠 + 등급 메탈릭 테두리 흔적(레전드가 특히 갖고 싶어 보이게)
 */
export function BadgeEmblem({
  badge,
  earned,
  size = 58,
  className = "",
}: {
  badge: EmblemBadge;
  earned: boolean;
  size?: number;
  className?: string;
}) {
  const tier = badge.tier;
  const meta = BADGE_TIERS[tier];
  const shape = badge.shape;
  const compact = size < 26;
  const mark = badge.mark ?? null;
  const markSub = badge.markSub ?? null;
  const clipId = `bh-clip-${shape}`;
  const metalId = `bh-metal-${tier}`;
  const innerId = `bh-inner-${tier}`;

  const innerTransform = "translate(32 32) scale(0.80) translate(-32 -32)";
  const markSize = mark
    ? mark.length >= 4
      ? 14
      : mark.length === 3
        ? markSub
          ? 15.5
          : 17.5
        : markSub
          ? 18
          : 20
    : 0;
  const contentFill = earned ? meta.ink : "#94a3b8";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{
        width: size,
        height: size,
        filter: earned && tier === "legend" ? `drop-shadow(0 0 5px ${meta.glow})` : undefined,
      }}
      data-tier={tier}
      data-earned={earned ? "true" : "false"}
    >
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className="block">
        <defs>
          <linearGradient id={metalId} x1="10%" y1="4%" x2="90%" y2="96%">
            {meta.stops.map((c, i) => (
              <stop key={c} offset={`${(i / Math.max(1, meta.stops.length - 1)) * 100}%`} stopColor={c} />
            ))}
          </linearGradient>
          <radialGradient id={innerId} cx="36%" cy="28%" r="88%">
            <stop offset="0%" stopColor={meta.innerFrom} />
            <stop offset="100%" stopColor={meta.innerTo} />
          </radialGradient>
          <linearGradient id="bh-sheen" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={clipId}>
            {shape === "medal" ? <circle cx="32" cy="32" r="27" /> : <path d={SHAPE_PATH[shape]} />}
          </clipPath>
        </defs>

        {earned ? (
          <>
            {/* 금속 링 (바깥 도형) */}
            <ShapeEl
              shape={shape}
              fill={`url(#${metalId})`}
              stroke={`url(#${metalId})`}
              strokeWidth={shape === "medal" ? 0 : 2.4}
              strokeOpacity={0.9}
              strokeLinejoin="round"
            />
            {/* 안쪽 원판 */}
            <ShapeEl shape={shape} transform={innerTransform} fill={`url(#${innerId})`} />
            <ShapeEl
              shape={shape}
              transform={innerTransform}
              fill="none"
              stroke="rgba(255,255,255,0.32)"
              strokeWidth={shape === "medal" ? 0.9 : 1.1}
              strokeLinejoin="round"
            />
            {/* 상단 광택 */}
            <g clipPath={`url(#${clipId})`}>
              <ellipse cx="24" cy="13" rx="30" ry="13" fill="url(#bh-sheen)" opacity="0.75" />
            </g>
            {/* 레전드 — 오로라 빛 반사 */}
            {tier === "legend" && !compact && (
              <g clipPath={`url(#${clipId})`} transform="skewX(-18)">
                <rect className="badge-sheen" x="-16" y="0" width="13" height="64" fill="rgba(255,255,255,0.62)" />
              </g>
            )}
            {/* 가운데 마크 or 심볼 */}
            {compact ? (
              <path
                d="M32 21.5 l2.6 7.9 7.9 2.6-7.9 2.6L32 42.5l-2.6-7.9-7.9-2.6 7.9-2.6Z"
                fill={meta.ink}
                opacity="0.95"
              />
            ) : mark ? (
              <>
                <text
                  x="32"
                  y={markSub ? 30 : 32.6}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={markSize}
                  fontWeight="900"
                  letterSpacing={mark.length >= 3 ? "-0.4" : "0"}
                  fill={meta.ink}
                  style={{ fontFamily: "var(--font-sans), sans-serif" }}
                >
                  {mark}
                </text>
                {markSub ? (
                  <text
                    x="32"
                    y="42.4"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="7"
                    fontWeight="800"
                    letterSpacing="0.2"
                    fill={meta.ink}
                    opacity="0.82"
                    style={{ fontFamily: "var(--font-sans), sans-serif" }}
                  >
                    {markSub}
                  </text>
                ) : null}
              </>
            ) : (
              <g
                transform="translate(32 32) scale(1.08) translate(-12 -12)"
                fill="none"
                stroke={meta.ink}
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {SYMBOL_PATHS[badge.symbol].map((d, i) => (
                  <path key={i} d={d} />
                ))}
              </g>
            )}
          </>
        ) : (
          <>
            {/* 미획득 — 실루엣 + 등급 메탈릭 테두리 흔적 */}
            <ShapeEl
              shape={shape}
              fill="#f8fafc"
              stroke={`url(#${metalId})`}
              strokeWidth={shape === "medal" ? 0 : 3}
              strokeOpacity={0.8}
              strokeLinejoin="round"
            />
            {shape === "medal" && (
              <ShapeEl
                shape={shape}
                fill="none"
                stroke={`url(#${metalId})`}
                strokeWidth={3.4}
                strokeOpacity={0.85}
              />
            )}
            <ShapeEl shape={shape} transform={innerTransform} fill="#eef2f7" opacity={0.95} />
            <ShapeEl
              shape={shape}
              transform={innerTransform}
              fill="none"
              stroke="#cbd5e1"
              strokeWidth={shape === "medal" ? 0.8 : 1}
              strokeLinejoin="round"
            />
            {compact ? (
              <path
                d="M32 21.5 l2.6 7.9 7.9 2.6-7.9 2.6L32 42.5l-2.6-7.9-7.9-2.6 7.9-2.6Z"
                fill="#94a3b8"
                opacity="0.45"
              />
            ) : mark ? (
              <>
                <text
                  x="32"
                  y={markSub ? 30 : 32.6}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={markSize}
                  fontWeight="900"
                  letterSpacing={mark.length >= 3 ? "-0.4" : "0"}
                  fill={contentFill}
                  opacity="0.5"
                  style={{ fontFamily: "var(--font-sans), sans-serif" }}
                >
                  {mark}
                </text>
                {markSub ? (
                  <text
                    x="32"
                    y="42.4"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="7"
                    fontWeight="800"
                    letterSpacing="0.2"
                    fill={contentFill}
                    opacity="0.42"
                    style={{ fontFamily: "var(--font-sans), sans-serif" }}
                  >
                    {markSub}
                  </text>
                ) : null}
              </>
            ) : (
              <g
                transform="translate(32 32) scale(1.08) translate(-12 -12)"
                fill="none"
                stroke={contentFill}
                strokeOpacity="0.5"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {SYMBOL_PATHS[badge.symbol].map((d, i) => (
                  <path key={i} d={d} />
                ))}
              </g>
            )}
            {/* 자물쇠 */}
            <g transform="translate(46.5 46.5)">
              <circle cx="0" cy="0" r="9.4" fill="#ffffff" stroke={`url(#${metalId})`} strokeWidth="1.6" />
              <path
                d="M-3 -1 V-3.3 a3 3 0 0 1 6 0 V-1"
                fill="none"
                stroke="#64748b"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <rect x="-4.3" y="-1.2" width="8.6" height="6.4" rx="1.6" fill="#64748b" />
            </g>
          </>
        )}
      </svg>
    </span>
  );
}
