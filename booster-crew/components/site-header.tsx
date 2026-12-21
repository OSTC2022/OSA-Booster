import { SiteNav } from "@/components/site-nav";
import { getSession, isCrewAdmin, isPendingCrewMember, isPlatformAdmin } from "@/lib/auth";

export async function SiteHeader() {
  const session = await getSession();
  const member = session?.member ?? null;
  const crew = session?.crew ?? null;

  return (
    <SiteNav
      isLoggedIn={Boolean(member)}
      pendingCrew={isPendingCrewMember(session)}
      crewId={crew?.id ?? null}
      isCrewAdmin={isCrewAdmin(member)}
      isPlatformAdmin={isPlatformAdmin(member)}
      memberName={member?.name ?? ""}
      crewName={crew?.name ?? ""}
    />
  );
}
