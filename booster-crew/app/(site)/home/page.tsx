import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CopyButton } from "@/components/copy-button";
import { CrewlessHome } from "@/components/crewless-home";
import { HomeCrewDirectory } from "@/components/home-crew-directory";
import { IconChat, IconTrophy, IconWatch } from "@/components/crewhub-icons";
import { getSession, isApprovedMember, isCrewAdmin } from "@/lib/auth";
import { getCrewDirectory } from "@/lib/crew-directory";
import { getCurrentSeason, getMembersByCrew, getTeamsByCrew } from "@/lib/data";
import { formatKm } from "@/lib/format";
import { getMyJoinApplications } from "@/lib/join-requests";
import { diffDateKeys, todayKstDateKey } from "@/lib/kst";
import { CREW_APPROVAL_THRESHOLD } from "@/lib/plans";
import { resolveSiteUrl } from "@/lib/site-url";
import { getDb } from "@/lib/supabase";
import type { CrewGarminConnectionRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "홈" };

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; approved?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login?next=/home");
  const { member, crew } = session;

  const myJoin = await getMyJoinApplications(member, crew);
  if (!crew || !isApprovedMember(member)) {
    const directory = await getCrewDirectory();
    return (
      <CrewlessHome
        memberName={member.name}
        memberStatus={member.join_status ?? "approved"}
        pendingCrewName={crew?.name ?? null}
        applications={myJoin.applications}
        directory={directory}
      />
    );
  }

  const db = getDb();
  const today = todayKstDateKey();
  const pending = (crew.approval_status ?? "approved") !== "approved";

  const [current, teams, directory, members, todayLogsRes, garminRes] = await Promise.all([
    getCurrentSeason(),
    getTeamsByCrew(crew.id),
    getCrewDirectory(),
    getMembersByCrew(crew.id),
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
  const approvalCount = members.length;
  const approvalPct = Math.min(100, Math.round((approvalCount / CREW_APPROVAL_THRESHOLD) * 100));
  const inviteLink = `${resolveSiteUrl()}/login?code=${crew.invite_code}`;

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
      {sp.welcome === "1" && !pending && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12.5px] leading-relaxed text-emerald-800">
          🎉 환영합니다! <b>{crew.name}</b> 크루가 개설되었습니다. 크루 코드는 아래 내 크루 카드와 크루방에서 확인할 수
          있어요.
        </div>
      )}
      {sp.approved === "1" && !pending && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12.5px] leading-relaxed font-semibold text-emerald-800">
          🎉 <b>{crew.name}</b> 크루가 정식 승인되었습니다! 이제 광장·대항전·다른 크루 둘러보기에 노출됩니다.
        </div>
      )}

      {/* 개설 승인 대기 — 코드로 10명이 모이면 자동 승인 */}
      {pending && (
        <section
          id="approval-status"
          className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-sky-50 p-5 shadow-soft sm:p-6"
        >
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">⏳ 개설 승인 대기 중</span>
            <span className="rounded-full bg-white px-2.5 py-1 text-slate-700">
              현재 {approvalCount} / {CREW_APPROVAL_THRESHOLD}명
            </span>
          </div>
          <h2 className="mt-3 text-lg leading-snug font-extrabold tracking-tight text-slate-900 sm:text-xl">
            크루 개설 승인 대기 중 (현재 {approvalCount} / {CREW_APPROVAL_THRESHOLD}명) — 크루 코드로{" "}
            {CREW_APPROVAL_THRESHOLD}명이 모이면 자동으로 정식 승인됩니다!
          </h2>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-amber-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
              style={{ width: `${approvalPct}%` }}
            />
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-stretch">
            <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
              <div>
                <div className="text-[10px] font-bold text-blue-600">크루 코드 (크루 내부 전용)</div>
                <div className="font-mono text-3xl font-extrabold tracking-[0.22em] text-slate-900">
                  {crew.invite_code}
                </div>
              </div>
              <CopyButton value={crew.invite_code} label="코드 복사" className="btn-primary !px-3.5 !py-2 !text-[12.5px]" />
            </div>
            <div className="min-w-0 flex-1 rounded-xl border border-sky-100 bg-white px-4 py-3">
              <div className="text-[10px] font-bold text-slate-500">크루 입장 링크</div>
              <div className="truncate text-[12px] text-slate-800">{inviteLink}</div>
              <div className="mt-1.5">
                <CopyButton value={inviteLink} label="링크 복사" />
              </div>
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-sky-100 bg-white p-3.5">
            <div className="text-[11px] font-bold text-slate-500">현재 합류 대기자 명단 ({approvalCount}명)</div>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {members.map((m) => (
                <li
                  key={m.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-sky-100 bg-sky-50 px-2.5 py-1 text-[12px] font-bold text-slate-800"
                >
                  {m.name}
                  {m.crew_role === "owner" && (
                    <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">크루장</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed text-slate-500">
            승인 전까지는 다른 크루 둘러보기 · 광장 크루 탐색 · 대항전 랭킹 · 대항전 참전에 노출되지 않습니다. 크루
            코드로 {CREW_APPROVAL_THRESHOLD}명이 모이면 자동으로 정식 승인됩니다.
          </p>
        </section>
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
            {/* 크루 코드 — 내 크루 멤버 전용 화면에서만 표시 */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-slate-600">
              <span className="text-slate-500">크루 코드</span>
              <span className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 font-mono text-[13px] font-extrabold tracking-[0.16em] text-slate-900">
                {crew.invite_code}
              </span>
              <CopyButton value={crew.invite_code} label="복사" className="btn-ghost !px-2.5 !py-1 !text-[11.5px]" />
              <span className="text-[11px] font-normal text-slate-400">우리 크루 안에서만 볼 수 있어요</span>
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2 sm:gap-3 lg:w-[360px]">
            <div className="panel-soft px-3.5 py-3">
              <div className="text-[11px] font-semibold text-slate-500">이번 시즌 누적 거리</div>
              <div className="mt-1 text-[22px] leading-none font-extrabold text-blue-600">
                {formatKm(mySeasonKm)}
                <span className="ml-0.5 text-[12px] font-bold text-slate-500">km</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {pending
                  ? "승인 후 대항전 참전"
                  : mySeasonRank
                    ? `우리 크루 ${mySeasonRank}위`
                    : entry
                      ? "이번 시즌 참전 중"
                      : "이번 시즌 미참전"}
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
          <Link href="/lounge" className="btn-ghost flex-1 !py-2.5 !text-[13px]">
            🏟️ 광장 가기
          </Link>
          <Link href="/me" className="btn-ghost flex-1 !py-2.5 !text-[13px]">
            <IconWatch className="h-4 w-4" />
            내 기록 / 가민 연동
          </Link>
          <Link href="/board" className="btn-ghost flex-1 !py-2.5 !text-[13px]">
            <IconTrophy className="h-4 w-4" />
            대항전 보기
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
      {pending ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-white px-4 py-3.5 text-[13px] font-bold text-slate-700">
          크루 개설 승인이 완료되면 대항전에 참전할 수 있어요
          <span className="shrink-0 text-[12px] font-semibold text-slate-400">승인 후 참전 가능</span>
        </div>
      ) : season ? (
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
          <span className="hidden shrink-0 text-[12px] font-bold text-white/90 sm:inline">보드 보기 →</span>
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
            <h2 className="text-[18px] font-extrabold tracking-tight text-slate-900">다른 크루 구경 · 자랑하기</h2>
            <p className="mt-0.5 text-[12.5px] text-slate-500">
              지역을 골라 크루허브에 모인 러닝 크루를 구경하고, 서로 자랑하고 정보를 나눠 보세요. 카드를 누르면 크루
              소개가 열립니다.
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
          viewer={{ loggedIn: true, myCrewId: crew.id, memberStatus: member.join_status ?? "approved" }}
        />
      </section>
    </div>
  );
}
