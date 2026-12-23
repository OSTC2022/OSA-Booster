import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { BackButton } from "@/components/back-button";
import { SeasonPodium } from "@/components/season-podium";
import { rankCrewStats, type PodiumEntry } from "@/lib/season-ranking";
import { getSession, isPendingCrewMember } from "@/lib/auth";
import { getCrewDirectory } from "@/lib/crew-directory";
import { getEndedSeasons, getSeasonEntries, getSeasonLogs } from "@/lib/data";
import { buildCrewStats } from "@/lib/stats";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow, CrewRow, CrewSeasonRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "명예의 전당",
  description: "역대 러닝 크루 대항전 우승 크루와 포디움 — 명예의 전당에서 지난 시즌 챔피언을 확인해 보세요.",
  alternates: { canonical: "/hall" },
};

export default async function HallPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=/hall");
  if (isPendingCrewMember(session)) redirect("/home");
  const db = getDb();
  // 1차 — 종료 시즌·크루 디렉터리·크루·멤버를 한 번에 병렬 조회 (기존 2단계 → 1단계)
  const [seasons, directory, crewsRes, membersRes] = await Promise.all([
    getEndedSeasons(),
    getCrewDirectory(),
    db.from("crews").select("*").order("created_at", { ascending: true }),
    db.from("crew_members").select("id, crew_id, name, team_id").eq("join_status", "approved"),
  ]);
  const entryMap = Object.fromEntries(directory.entries.map((e) => [e.id, e]));
  const modalViewer = {
    loggedIn: Boolean(session),
    myCrewId: session?.crew?.id ?? null,
    memberStatus: session?.member.join_status ?? "approved",
  };
  const crewsData = crewsRes.data;
  const membersData = membersRes.data;
  const crews = ((crewsData as CrewRow[]) ?? []).filter(
    (c) => (c.approval_status ?? "approved") === "approved",
  );
  const members = (membersData as Pick<CrewMemberRow, "id" | "crew_id" | "name" | "team_id">[]) ?? [];

  const items: { season: CrewSeasonRow; ranked: PodiumEntry[] }[] = [];
  for (const season of seasons) {
    const [entries, logs] = await Promise.all([getSeasonEntries(season.id), getSeasonLogs(season)]);
    const ranked = rankCrewStats(buildCrewStats({ crews, entries, members, logs }));
    items.push({ season, ranked });
  }

  return (
    <div className="space-y-5">
      <section className="panel relative overflow-hidden p-5 text-center sm:p-7">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[460px] -translate-x-1/2 rounded-full bg-amber-50 blur-3xl" />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-extrabold tracking-wide text-amber-700">
            HALL OF FAME
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            🏆 크루원 명예의 전당
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-[13px] leading-relaxed text-slate-700 sm:text-[14px]">
            종료된 시즌의 최종 순위를 포디움으로 보관합니다. 1위(금) · 2위(은) · 3위(동) 주인공과
            전체 순위를 한눈에 확인하세요.
          </p>
          <div className="mt-4 flex justify-center">
            <BackButton fallbackHref="/board" testId="hall-back" />
          </div>
        </div>
      </section>

      {items.length === 0 ? (
        <section className="panel p-10 text-center">
          <p className="text-[15px] font-bold text-slate-900">아직 종료된 시즌이 없습니다.</p>
          <p className="mt-1 text-[13px] text-slate-500">
            시즌이 끝나면 여기에 포디움과 최종 순위가 정리됩니다.
          </p>
          <Link href="/board" className="btn-primary mt-4">
            진행 중인 대항전 보기
          </Link>
        </section>
      ) : (
        items.map((item, i) => (
          <SeasonPodium
            key={item.season.id}
            season={item.season}
            ranked={item.ranked}
            badge={i === 0 ? "🏆 최신 명예의 전당" : "🏆 명예의 전당"}
            entryMap={entryMap}
            viewer={modalViewer}
            seasonName={directory.seasonName}
            seasonCrewCount={directory.seasonCrewCount}
            windowDays={directory.windowDays}
          />
        ))
      )}
    </div>
  );
}
