import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoungeForm } from "@/components/lounge-form";
import { getSession, isPendingCrewMember, isPlatformAdmin } from "@/lib/auth";
import { isLoungeCategory } from "@/lib/lounge";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "광장 글쓰기" };

export default async function LoungeNewPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent("/lounge/new")}`);
  if (isPendingCrewMember(session)) redirect("/home");

  return (
    <LoungeForm
      mode="create"
      canPin={isPlatformAdmin(session.member)}
      initialCategory={isLoungeCategory(sp.category) ? sp.category : undefined}
    />
  );
}
