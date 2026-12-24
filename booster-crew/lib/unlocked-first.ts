/**
 * 꾸미기 옵션 정렬 — 해금된(사용 가능한) 항목을 앞으로, 잠긴(미해금) 항목을 뒤로 보낸다.
 *  · 안정 정렬(stable partition): 각 그룹 안에서는 기존 정의 순서를 그대로 유지한다.
 *  · 현재 선택/적용 중인 항목은 해금된 항목이므로 항상 앞쪽(해금 그룹)에 위치한다.
 *  · MY CARD 꾸미기(포인트 색상·테두리·PB 배너 톤) · MY CREW 꾸미기(포인트 색상·테두리 글로우·마일리지 창 색상) ·
 *    원형 크루 엠블럼 테두리 12종에서 공용으로 쓴다. (해금 판정은 각 도메인 함수가 담당)
 */
export function sortUnlockedFirst<T>(items: readonly T[], isUnlocked: (item: T) => boolean): T[] {
  const unlocked: T[] = [];
  const locked: T[] = [];
  for (const item of items) {
    if (isUnlocked(item)) unlocked.push(item);
    else locked.push(item);
  }
  return [...unlocked, ...locked];
}
