/**
 * 공개 프로필 카드(소속 크루 칸)에서 보여 줄 '메인 크루' 선택 규칙 — 순수 함수(테스트 가능).
 *
 *  · 1순위: ⭐ 메인 크루(대항전 대표, is_competition_crew=true) — 별표 버튼으로 바꾸는 값
 *  · 2순위: 주 크루(is_primary=true) — 가입/크루 이동 시 동기화되는 값
 *  · 3순위: 승인된 소속 중 먼저 가입한 크루
 *  · 4순위: 승인 대기 소속 → 아무것도 없으면 null (호출부가 crew_members.crew_id 로 폴백)
 *
 * 별표(메인 크루) 변경은 is_competition_crew 만 바꾸고 crew_members.crew_id / is_primary 는 그대로라,
 * crew_members.crew_id 만 보면 메인 크루를 바꾼 뒤에도 옛 크루(예: 부스터 러닝크루)가 계속 나왔다.
 */
export type ProfileCrewMembershipLike = {
  crewId?: string | null;
  joinStatus?: string | null;
  isPrimary?: boolean;
  isCompetitionCrew?: boolean;
};

export function pickProfileCrewMembership<T extends ProfileCrewMembershipLike>(
  memberships: readonly T[] | null | undefined,
): T | null {
  const list = memberships ?? [];
  if (list.length === 0) return null;
  const approved = list.filter((m) => (m.joinStatus ?? "approved") === "approved");
  return (
    approved.find((m) => m.isCompetitionCrew) ??
    approved.find((m) => m.isPrimary) ??
    approved[0] ??
    list.find((m) => m.isPrimary) ??
    list[0] ??
    null
  );
}
