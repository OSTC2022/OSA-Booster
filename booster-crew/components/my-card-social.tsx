/**
 * /home MY CARD 상단 소셜 지표 — 받은 팔로워 수만 인스타식 2줄 미니 지표(숫자 / 팔로워)로 표시.
 *  · 좋아요 버튼·칩은 MY CARD 표면에서 제거(DB·API는 그대로 유지)
 *  · 높이 30px 로 MY CREW 상단 액션 행과 수직 정렬을 맞춘다
 */
export function MyCardSocial({
  subscriberCount,
  testIdPrefix = "home-my-card",
}: {
  memberId: string;
  initialLikeCount: number;
  initialLikedByMe: boolean;
  subscriberCount: number;
  /** testid 접두사 — `${prefix}-social`, `${prefix}-subscribers` */
  testIdPrefix?: string;
}) {
  return (
    <div className="flex items-center justify-end" data-testid={`${testIdPrefix}-social`}>
      <span
        data-testid={`${testIdPrefix}-subscribers`}
        className="inline-flex h-[30px] flex-col items-end justify-center leading-none"
      >
        <span className="tabular-nums text-[13px] leading-none font-extrabold text-blue-700">{subscriberCount}</span>
        <span className="mt-[3px] text-[10px] leading-none font-bold text-slate-500">팔로워</span>
      </span>
    </div>
  );
}
