import { SiteNav } from "@/components/site-nav";
import { getSession, isCrewAdmin, isPendingCrewMember, isPlatformAdmin } from "@/lib/auth";
import { getUnreadNotificationCount } from "@/lib/social";

export async function SiteHeader() {
  const session = await getSession();
  const member = session?.member ?? null;
  const crew = session?.crew ?? null;
  // 헤더 종(🔔) 미읽음 배지 — 로그인 회원만 가벼운 count 조회
  const unreadCount = member ? await getUnreadNotificationCount(member.id) : 0;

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
    />
  );
}
