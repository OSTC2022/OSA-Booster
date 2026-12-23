import { notFound, redirect } from "next/navigation";

import { findCrewByInviteCode } from "@/lib/crew-training-data";
import { todayKstDateKey } from "@/lib/kst";
import { getMondayKeyForDateKey } from "@/lib/training-shared";

export const dynamic = "force-dynamic";

/** `/t/{crewCode}` — 주차를 생략하면 이번 주 주간 훈련표 공유 링크로 이동 */
export default async function SharedTrainingCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const crew = await findCrewByInviteCode(code);
  if (!crew) notFound();
  const weekStart = getMondayKeyForDateKey(todayKstDateKey());
  redirect(`/t/${encodeURIComponent((crew.invite_code ?? code).toUpperCase())}/${weekStart}`);
}
