import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CrewMarathonBoard } from "@/components/crew-marathon-board";
import { CrewRoomTabs } from "@/components/crew-room-tabs";
import { getSession, isApprovedMember, isCrewAdmin } from "@/lib/auth";
import { loadMarathonBundle } from "@/lib/crew-marathon-data";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "대회 일정" };

export default async function CrewMarathonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  const { data: crewData } = await db.from("crews").select("*").eq("id", id).maybeSingle();
  if (!crewData) notFound();
  const crew = crewData as CrewRow;

  const session = await getSession();
  if (!session || session.member.crew_id !== crew.id || !isApprovedMember(session.member)) {
    return (
      <div className="panel mx-auto max-w-lg p-8 text-center">
        <h1 className="text-lg font-extrabold text-slate-900">🔒 크루원 전용 공간입니다</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
          <b className="text-slate-800">{crew.name}</b> 대회 일정은 이 크루의 크루원만 볼 수 있습니다.
          {session
            ? " 크루 코드로 이 크루에 합류하면 대회 일정을 보고 참가 신청할 수 있어요."
            : " 로그인 후 크루원만 이용할 수 있어요."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {session ? (
            <Link href={`/crews/${crew.id}`} className="btn-ghost">
              크루 페이지로
            </Link>
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(`/crews/${crew.id}/marathon`)}`}
              className="btn-primary"
            >
              로그인 / 크루 합류
            </Link>
          )}
        </div>
      </div>
    );
  }

  const bundle = await loadMarathonBundle(crew, session.member);

  return (
    <div className="space-y-5">
      <CrewRoomTabs crewId={crew.id} active="marathon" canManage={isCrewAdmin(session.member)} />
      <CrewMarathonBoard initialBundle={bundle} />
    </div>
  );
}
