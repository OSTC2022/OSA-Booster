import Link from "next/link";

export const BRAND_NAME = "크루허브";
export const BRAND_EN = "CrewHub";
export const BRAND_TAGLINE = "전국 러닝 크루가 모이는 크루대항전·크루방 플랫폼";

const GRADIENT_ID = "crewhub-mark-bg";

/** CrewHub 스포티 심볼 마크 — 블루 그라데이션 위 속도감 있는 러닝 트랙/날개 모노그램 */
export function CrewHubMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[28%] shadow-[0_6px_18px_-6px_rgba(37,99,235,0.55)] ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="h-full w-full" fill="none">
        <defs>
          <linearGradient id={GRADIENT_ID} x1="4" y1="2" x2="60" y2="62" gradientUnits="userSpaceOnUse">
            <stop stopColor="#38bdf8" />
            <stop offset="0.55" stopColor="#2563eb" />
            <stop offset="1" stopColor="#1d4ed8" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" fill={`url(#${GRADIENT_ID})`} />
        <path
          d="M13 44.5C23 44.5 29.5 39.5 34 29.5C37.5 22 42.5 18 51 18L45.5 26C42.5 26 40.5 27.5 38.5 31.5C34 41 26.5 48 16.5 48C12.5 48 11 46.5 13 44.5Z"
          fill="#ffffff"
        />
        <path
          d="M20 33.5C24.5 33.5 27.5 30.5 30.5 24.5C32.5 20.5 35.5 18.5 40 18.5L37.5 22.5C35.5 22.8 34 24.2 32.5 27C29.5 33 26 36.5 21.5 36.5C19.5 36.5 18.5 34.3 20 33.5Z"
          fill="#ffffff"
          fillOpacity="0.55"
        />
        <path
          d="M39.5 42.5C44.5 38.5 48 33.5 49.5 27.5L54 31C51.5 38 46.5 43.5 40.5 47.5Z"
          fill="#ffffff"
          fillOpacity="0.9"
        />
        <path d="M15.5 22.5L27.5 16.5L25.5 20.5L20 23.5Z" fill="#ffffff" fillOpacity="0.7" />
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
  const sizeClass = compact ? "text-[18px]" : "text-[21px]";
  const content = (
    <>
      <CrewHubMark className={markClassName} />
      <span
        className={`inline-flex items-baseline leading-none font-extrabold tracking-tight ${sizeClass}`}
        data-testid="crewhub-wordmark"
      >
        <span className={tone === "light" ? "text-white" : "text-[#0f172a]"}>Crew</span>
        <span className={tone === "light" ? "text-sky-300" : "text-[#2563eb]"}>Hub</span>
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
      aria-label="CrewHub 홈으로"
    >
      {content}
    </Link>
  );
}
