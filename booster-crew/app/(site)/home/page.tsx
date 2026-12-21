import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { HomeCrewDirectory } from "@/components/home-crew-directory";
import { IconChat, IconTrophy, IconWatch } from "@/components/crewhub-icons";
import { getSession, isCrewAdmin } from "@/lib/auth";
import { getCrewDirectory } from "@/lib/crew-directory";
import { getCurrentSeason, getTeamsByCrew } from "@/lib/data";
import { formatKm } from "@/lib/format";
import { diffDateKeys, todayKstDateKey } from "@/lib/kst";
import { getDb } from "@/lib/supabase";
import type { CrewGarminConnectionRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "홈" };

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login?next=/home");
  const { member, crew } = session;

  const db = getDb();
  const today = todayKstDateKey();

  const [current, teams, directory, todayLogsRes, garminRes] = await Promise.all([
    getCurrentSeason(),
    getTeamsByCrew(crew.id),
    getCrewDirectory(),
    db
      .from("crew_mileage_logs")
      .select("credited_km")
      .eq("member_id", member.id)
      .eq("activity_date", today),
    db
      .from("crew_garmin_connections")
      .select("garmin_user_id, connected_at")
      .eq("member_id", member.id)
      .maybeSingle(),
  ]);

  const team = teams.find((t) => t.id === member.team_id) ?? null;
  const todayLogs = (todayLogsRes.data as { credited_km: number | string }[]) ?? [];
  const todayCount = todayLogs.length;
  const todayKm = todayLogs.reduce((sum, row) => sum + Number(row.credited_km ?? 0), 0);
  const garminConnected = Boolean(garminRes.data as Pick<CrewGarminConnectionRow, "garmin_user_id" | "connected_at"> | null);

  const season = current?.season ?? null;
  const phase = current?.phase ?? null;
  const entry = current?.entries.find((e) => e.crew_id === crew.id) ?? null;
  const myEntry = directory.entries.find((e) => e.id === crew.id) ?? null;
  const mySeasonKm = myEntry?.seasonTotalKm ?? 0;
  const mySeasonRank = myEntry?.seasonRank ?? null;

  let ddayLabel = "";
  let rankLabel = "";
  if (season) {
    if (phase === "scheduled") {
      ddayLabel = `시작 D-${Math.max(0, diffDateKeys(today, season.start_date))}`;
      rankLabel = entry ? "우리 크루 참전 예정" : "이번 시즌 미참전";
    } else if (phase === "active") {
      const left = diffDateKeys(today, season.end_date);
      ddayLabel = left <= 0 ? "D-DAY" : `D-${left}`;
      if (mySeasonRank) {
        rankLabel = `우리 크루 ${mySeasonRank}위 / ${directory.seasonCrewCount}개 크루`;
      } else {
        rankLabel = entry ? "우리 크루 참전 중" : "이번 시즌 미참전";
      }
    } else {
      ddayLabel = "종료";
      rankLabel = mySeasonRank ? `최종 ${mySeasonRank}위` : entry ? "참전 완료" : "이번 시즌 미참전";
    }
  }

  const hasAccount = Boolean(member.username && member.password_hash);
  const roleLabel = member.crew_role === "owner" ? "크루장" : member.crew_role === "manager" ? "운영진" : null;

  return (
    <div className="space-y-5">
      {sp.welcome === "1" && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12.5px] leading-relaxed text-emerald-800">
          🎉 환영합니다! <b>{crew.name}</b>의 새 크루가 개설되었습니다. 초대 코드{" "}
          <b className="font-mono tracking-[0.12em]">{crew.invite_code}</b>를 크루원에게 공유해 보세요.
        </div>
      )}

      {/* 상단 — 내 크루 카드 */}
      <section className="panel relative overflow-hidden p-5 sm:p-6">
        <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: crew.color }} />
        <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-sky-100 blur-3xl" />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="text-[10.5px] font-extrabold tracking-[0.2em] text-blue-600">MY CREW</div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <h1 className="min-w-0 truncate text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[28px]">
                {crew.name}
              </h1>
              {team && (
                <span
                  className="rounded-full px-2.5 py-1 text-[11.5px] font-bold"
                  style={{ background: `${team.color}1f`, color: team.color }}
                >
                  {team.name}
                </span>
              )}
              {roleLabel && (
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11.5px] font-bold text-blue-700">
                  {roleLabel}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[13px] text-slate-600">
              안녕하세요, <b className="font-bold text-slate-900">{member.name}</b>님
              {crew.tagline ? ` · ${crew.tagline}` : ""}
            </p>
            <p className="mt-1 text-[12px] text-slate-500">
              {team ? `내 팀 · ${team.name}` : "내 팀 · 아직 미배정"}
            </p>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2 sm:gap-3 lg:w-[360px]">
            <div className="panel-soft px-3.5 py-3">
              <div className="text-[11px] font-semibold text-slate-500">이번 시즌 누적 거리</div>
              <div className="mt-1 text-[22px] leading-none font-extrabold text-blue-600">
                {formatKm(mySeasonKm)}
                <span className="ml-0.5 text-[12px] font-bold text-slate-500">km</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {mySeasonRank ? `우리 크루 ${mySeasonRank}위` : entry ? "이번 시즌 참전 중" : "이번 시즌 미참전"}
              </div>
            </div>
            <div className="panel-soft px-3.5 py-3">
              <div className="text-[11px] font-semibold text-slate-500">오늘 내 기록</div>
              {todayCount > 0 ? (
                <>
                  <div className="mt-1 text-[22px] leading-none font-extrabold text-emerald-600">
                    {formatKm(todayKm)}
                    <span className="ml-0.5 text-[12px] font-bold text-slate-500">km</span>
                  </div>
                  <div className="mt-1 text-[11px] font-semibold text-emerald-600">
                    ✓ 오늘 기록 완료 · {todayCount}회
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-1 text-[22px] leading-none font-extrabold text-slate-400">
                    0<span className="ml-0.5 text-[12px] font-bold text-slate-500">km</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {garminConnected ? "가민 연동됨 · 아직 기록 없음" : "오늘은 아직 기록이 없어요"}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="relative mt-5 flex flex-col gap-2 border-t border-sky-100 pt-4 sm:flex-row">
          <Link href={`/crews/${crew.id}/room`} className="btn-primary flex-1 !py-2.5 !text-[13px]">
            <IconChat className="h-4 w-4" />
            우리 크루방 가기
          </Link>
          <Link href="/me" className="btn-ghost flex-1 !py-2.5 !text-[13px]">
            <IconWatch className="h-4 w-4" />
            내 기록 / 가민 연동
          </Link>
          <Link href="/board" className="btn-ghost flex-1 !py-2.5 !text-[13px]">
            <IconTrophy className="h-4 w-4" />
            대항전 순위 보기
          </Link>
        </div>

        {!hasAccount && (
          <div className="relative mt-3 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-[12px] text-slate-700">
            아직 아이디·비밀번호를 등록하지 않았어요.{" "}
            <Link href="/me#account" className="font-bold text-blue-700 hover:underline">
              내 기록에서 등록하기 →
            </Link>
          </div>
        )}
      </section>

      {/* 중단 — 진행 중인 대항전 1줄 요약 바 */}
      {season ? (
        <Link
          href="/board"
          className="group flex items-center gap-3 rounded-2xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-3.5 text-white shadow-[0_12px_26px_-16px_rgba(37,99,235,0.7)] transition hover:brightness-105"
        >
          <IconTrophy className="h-5 w-5 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-bold">
            <span className="min-w-0 truncate">{season.name}</span>
            <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-extrabold">
              {ddayLabel}
            </span>
            <span className="text-[12px] font-semibold text-sky-100">{rankLabel}</span>
          </div>
          <span className="hidden shrink-0 text-[12px] font-bold text-white/90 sm:inline">순위 보기 →</span>
        </Link>
      ) : (
        <Link
          href="/board"
          className="flex items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-white px-4 py-3.5 text-[13px] font-bold text-slate-700 transition hover:border-sky-300"
        >
          진행 중인 대항전이 없어요
          <span className="text-blue-600">대항전 보기 →</span>
        </Link>
      )}

      {/* 하단 — 다른 크루들 카드 그리드 */}
      <section>
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-extrabold tracking-tight text-slate-900">다른 크루 둘러보기</h2>
            <p className="mt-0.5 text-[12.5px] text-slate-500">
              지역을 골라 크루허브에 모인 러닝 크루를 찾아보세요. 카드를 누르면 크루 소개가 열립니다.
            </p>
          </div>
          <Link
            href="/lounge?tab=crews"
            className="hidden shrink-0 text-[12px] font-bold text-blue-600 hover:underline sm:inline"
          >
            광장에서 보기 →
          </Link>
        </div>
        <HomeCrewDirectory
          entries={directory.entries}
          myCrewId={crew.id}
          seasonName={directory.seasonName}
          seasonCrewCount={directory.seasonCrewCount}
          windowDays={directory.windowDays}
          isCrewAdmin={isCrewAdmin(member)}
        />
      </section>
    </div>
  );
}
