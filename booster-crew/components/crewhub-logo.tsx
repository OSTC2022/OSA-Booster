import Link from "next/link";

export const BRAND_NAME = "크루허브";
export const BRAND_EN = "CrewHub";
export const BRAND_TAGLINE = "전국 러닝 크루가 모이는 크루대항전·크루방 플랫폼";

const GRADIENT_ID = "crewhub-mark-bg";

/** 크루허브 심볼 마크 — 러닝 트랙 고리 위, 크루원 노드가 중심 허브로 모이는 모양 */
export function CrewHubMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[28%] shadow-[0_6px_16px_-6px_rgba(240,82,20,0.6)] ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="h-full w-full" fill="none">
        <defs>
          <linearGradient id={GRADIENT_ID} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop stopColor="#ff8a3d" />
            <stop offset="0.55" stopColor="#ff5f1f" />
            <stop offset="1" stopColor="#d63a0c" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill={`url(#${GRADIENT_ID})`} />
        <circle
          cx="32"
          cy="32"
          r="21"
          stroke="#ffffff"
          strokeOpacity="0.4"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeDasharray="92 40"
          transform="rotate(-58 32 32)"
        />
        <path
          d="M32 31.5V17.5M32 32l13 9.5M32 32l-13 9.5"
          stroke="#ffffff"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <circle cx="32" cy="15.5" r="4.2" fill="#ffffff" />
        <circle cx="46.5" cy="42.5" r="4.2" fill="#ffffff" />
        <circle cx="17.5" cy="42.5" r="4.2" fill="#ffffff" />
        <circle cx="32" cy="32" r="6.4" fill="#ffffff" />
        <circle cx="32" cy="32" r="2.6" fill="#ff5f1f" />
      </svg>
    </span>
  );
}

type LogoProps = {
  href?: string | null;
  /** default: 밝은 배경 위 짙은 글자 · light: 어두운 배경 위 흰 글자 */
  tone?: "default" | "light";
  compact?: boolean;
  className?: string;
  markClassName?: string;
};

export function CrewHubLogo({
  href = "/",
  tone = "default",
  compact = false,
  className = "",
  markClassName = "h-9 w-9",
}: LogoProps) {
  const content = (
    <>
      <CrewHubMark className={markClassName} />
      <span className="flex flex-col leading-none">
        <span
          className={`text-[17px] font-extrabold tracking-tight ${
            tone === "light" ? "text-white" : "text-slate-950"
          }`}
        >
          {BRAND_NAME}
        </span>
        {!compact && (
          <span
            className={`mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] ${
              tone === "light" ? "text-ember-300" : "text-brand-600"
            }`}
          >
            {BRAND_EN}
          </span>
        )}
      </span>
    </>
  );

  if (href === null) {
    return <span className={`inline-flex items-center gap-2.5 ${className}`}>{content}</span>;
  }

  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2.5 ${className}`}
      aria-label={`${BRAND_NAME} 홈으로`}
    >
      {content}
    </Link>
  );
}
