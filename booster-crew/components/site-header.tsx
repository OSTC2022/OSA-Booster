import { SiteNav } from "@/components/site-nav";
import { approvedMemberships, canCreateCrewNow, getSession, isCrewAdmin, isPendingCrewMember, isPlatformAdmin } from "@/lib/auth";
import { countMemberCrews } from "@/lib/crew-memberships";
import { getUnreadNotificationCount } from "@/lib/social";

export async function SiteHeader() {
  const session = await getSession();
  const member = session?.member ?? null;
  const crew = session?.crew ?? null;
  // 헤더 종(🔔) 미읽음 배지 — 로그인 회원만 가벼운 count 조회
  const unreadCount = member ? await getUnreadNotificationCount(member.id) : 0;
  // 소속 크루(최대 2개) 전환 메뉴용
  const crews = approvedMemberships(session).map((m) => ({
    id: m.crewId,
    name: m.crew.name,
    color: m.crew.color,
    role: m.role,
    isPrimary: m.isPrimary,
    isCompetitionCrew: m.isCompetitionCrew,
  }));
  // 새 크루 개설 가능 여부 — /api/crew/create 와 같은 기준(최대 2개 · 승인 대기 아님)
  const crewCount = member ? await countMemberCrews(member.id).catch(() => session?.memberships.length ?? 0) : 0;
  const canCreateCrew = canCreateCrewNow(session, crewCount);

  return (
    <SiteNav
      isLoggedIn={Boolean(member)}
      pendingCrew={isPendingCrewMember(session)}
      crewId={crew?.id ?? null}
      isCrewAdmin={isCrewAdmin(member)}
      isPlatformAdmin={isPlatformAdmin(member)}
      memberName={member?.name ?? ""}
      crewName={crew?.name ?? ""}
      unreadCount={unreadCount}
      crews={crews}
      activeCrewId={crew?.id ?? null}
      canCreateCrew={canCreateCrew}
    />
  );
}
