import { SiteNav } from "@/components/site-nav";
import { approvedMemberships, getSession, isCrewAdmin, isPendingCrewMember, isPlatformAdmin } from "@/lib/auth";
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
    />
  );
}
