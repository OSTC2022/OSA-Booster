import Link from "next/link";

export const BRAND_NAME = "크루허브";
export const BRAND_EN = "CrewHub";
export const BRAND_TAGLINE = "전국 러닝 크루가 모이는 크루대항전·크루방 플랫폼";

/** CrewHub 인터로킹 트랙 심볼 마크 — 투명 배경 정사각형 PNG(/crewhub-logo.png) */
export function CrewHubMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/crewhub-logo.png?v=4"
        alt=""
        data-testid="crewhub-mark"
        className="h-full w-full object-contain"
      />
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
