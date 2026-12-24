import type { CrewDday } from "@/lib/crew-events";

/**
 * 크루 카드 D-Day 미니멀 알약 배지 — 크루방 히어로 · 홈 MY CREW · 크루 관리 미리보기 · 광장 크루 카드 공용
 *  · 예: `D-12 · 창단 정모` / `D-87 · 2027 서울마라톤` / `D-DAY · 정기런`
 *  · 과거 날짜는 resolveCrewDday 단계에서 이미 숨김(null) · D-7 이내는 로열 블루로 살짝 강조
 */
export function CrewDdayPill({
  dday,
  testId = "crew-dday-pill",
  className = "",
  compact = false,
}: {
  dday: CrewDday | null | undefined;
  testId?: string;
  className?: string;
  compact?: boolean;
}) {
  if (!dday) return null;
  const urgent = dday.daysUntil <= 7;
  return (
    <span
      data-testid={testId}
      data-dday={dday.ddayText}
      data-dday-source={dday.sourceType}
      data-dday-date={dday.dateKey}
      title={`${dday.label} · ${dday.dateKey} (${dday.ddayText})`}
      className={`inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 leading-none font-extrabold whitespace-nowrap ${
        urgent ? "border-blue-600 bg-blue-600 text-white" : "border-blue-200 bg-blue-50 text-blue-700"
      } ${compact ? "text-[10px]" : "text-[10.5px]"} ${className}`}
    >
      <span className="shrink-0 tabular-nums tracking-tight" data-testid={`${testId}-dd`}>
        {dday.ddayText}
      </span>
      <span className={urgent ? "text-blue-200" : "text-blue-300"} aria-hidden="true">
        ·
      </span>
      <span className="min-w-0 max-w-[148px] truncate" data-testid={`${testId}-label`}>
        {dday.label}
      </span>
    </span>
  );
}
