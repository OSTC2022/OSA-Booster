/**
 * MY CARD 소셜 지표 — 받은 팔로워 수만 표시 (좋아요 버튼·칩은 MY CARD 표면에서 제거, DB·API는 그대로 유지).
 *  · MY CREW 카드의 `N명 크루원` 줄과 같은 위치(아바타 우측 · 이름/소개 아래)에 같은 높이로 놓인다
 *    — 숫자 17px extrabold slate-900 + 라벨 11px bold slate-400, min-h-6(24px) 행 가운데 정렬
 *  · 문구는 `0 팔로워` (이모지 없음 · `명` 없음)
 */
export function MyCardSocial({
  subscriberCount,
  testIdPrefix = "home-my-card",
  className = "",
}: {
  memberId: string;
  initialLikeCount: number;
  initialLikedByMe: boolean;
  subscriberCount: number;
  /** testid 접두사 — `${prefix}-social`, `${prefix}-subscribers` */
  testIdPrefix?: string;
  className?: string;
}) {
  return (
    <div
      className={`flex min-h-6 flex-wrap items-center gap-x-2.5 gap-y-1.5 ${className}`}
      data-testid={`${testIdPrefix}-social`}
    >
      <div className="flex items-end gap-1.5">
        <span
          data-testid={`${testIdPrefix}-subscribers`}
          className="text-[17px] leading-none font-extrabold tabular-nums text-slate-900"
        >
          {subscriberCount}
        </span>
        <span className="text-[11px] leading-none font-bold text-slate-400">팔로워</span>
      </div>
    </div>
  );
}
