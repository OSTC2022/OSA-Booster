import Link from "next/link";

export const BRAND_NAME = "크루원";
export const BRAND_EN = "CrewOne";
export const BRAND_TAGLINE = "전국 러닝 크루가 모이는 크루 러닝 플랫폼";

/** CrewOne 심볼 마크 — 투명 배경 정사각형 PNG(/crewone-symbol.png) */
export function CrewOneMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/crewone-symbol.png?v=8"
        alt=""
        data-testid="crewone-mark"
        className="h-full w-full object-contain"
      />
    </span>
  );
}

type LogoProps = {
  href?: string | null;
  /** compact: 헤더용 조금 작은 로고 */
  compact?: boolean;
  /** 로고 이미지 높이 클래스 — 기본은 compact ? "h-7 sm:h-8" : "h-8 sm:h-9" */
  sizeClassName?: string;
  className?: string;
};

/** CrewOne 가로 로크업 로고(심볼 + CREW ONE) — /crewone-logo.png */
export function CrewOneLogo({
  href = "/",
  compact = false,
  sizeClassName,
  className = "",
}: LogoProps) {
  const sizeClass = sizeClassName ?? (compact ? "h-7 sm:h-8" : "h-8 sm:h-9");
  const content = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/crewone-logo.png?v=8"
      alt={`${BRAND_NAME} (${BRAND_EN})`}
      data-testid="crewone-wordmark"
      className={`${sizeClass} w-auto shrink-0 object-contain`}
    />
  );

  if (href === null) {
    return <span className={`inline-flex items-center ${className}`}>{content}</span>;
  }

  return (
    <Link
      href={href}
      className={`inline-flex items-center ${className}`}
      aria-label={`${BRAND_NAME} 홈으로`}
    >
      {content}
    </Link>
  );
}

/** 세로형 워드마크(심볼 + CREW ONE) — 로그인·비밀번호 찾기 화면용 */
export function CrewOneWordmark({ className = "h-16" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/crewone-wordmark.png?v=8"
      alt={`${BRAND_NAME} (${BRAND_EN})`}
      data-testid="crewone-wordmark"
      className={`${className} w-auto object-contain`}
    />
  );
}
