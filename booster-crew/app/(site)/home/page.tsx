import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CrewAvatar } from "@/components/crew-avatar";
import { MonthlyMileageGauge } from "@/components/crew-card";
import { CrewCodeReveal } from "@/components/crew-code-reveal";
import { CrewlessHome } from "@/components/crewless-home";
import { HomeCrewDirectory } from "@/components/home-crew-directory";
import { IconChat, IconTrophy, IconWatch } from "@/components/crewhub-icons";
import { getSession, isApprovedMember, isCrewAdmin } from "@/lib/auth";
import { getCrewDirectory } from "@/lib/crew-directory";
import { getCurrentSeason, getMembersByCrew, getTeamsByCrew } from "@/lib/data";
import { formatKm } from "@/lib/format";
import { getMyJoinApplications } from "@/lib/join-requests";
import { diffDateKeys, todayKstDateKey } from "@/lib/kst";
import { featuredPbLabel, featuredPbValue, normalizeFeaturedPb } from "@/lib/pb";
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
  const monthStart = `${today.slice(0, 7)}-01`;
  const pending = (crew.approval_status ?? "approved") !== "approved";

  const [current, teams, directory, members, todayLogsRes, monthLogsRes, garminRes] = await Promise.all([
    getCurrentSeason(),
    getTeamsByCrew(crew.id),
    getCrewDirectory(),
    getMembersByCrew(crew.id),
    db
      .from("crew_mileage_logs")
      .select("credited_km")
      .eq("member_id", member.id)
      .eq("activity_date", today)
      .eq("mileage_counted", true),
    db
      .from("crew_mileage_logs")
      .select("credited_km")
      .eq("member_id", member.id)
      .gte("activity_date", monthStart)
      .lte("activity_date", today)
      .eq("mileage_counted", true),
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
  const monthLogs = (monthLogsRes.data as { credited_km: number | string }[]) ?? [];
  const monthKm = monthLogs.reduce((sum, row) => sum + Number(row.credited_km ?? 0), 0);
  const featuredPb = normalizeFeaturedPb(member.featured_pb);
  const myFeaturedPbValue = featuredPbValue(featuredPb, {
    pb5k: member.pb_5k,
    pb10k: member.pb_10k,
    pbHalf: member.pb_half,
    pbFull: member.pb_full,
  });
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
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
              <div className="text-[10px] font-bold text-blue-600">크루 초대 (크루 코드·링크는 버튼을 눌러 복사)</div>
              <div className="mt-1.5">
                <CrewCodeReveal
                  code={crew.invite_code}
                  inviteLink={inviteLink}
                  testIdPrefix="home-pending-code"
                  buttonClassName="btn-primary !px-3.5 !py-2 !text-[12.5px]"
                />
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

      {/* 상단 — 가로 듀얼 카드: 내 크루 카드 + 내 카드 */}
      <section className="grid gap-4 lg:grid-cols-2" data-testid="home-dual-cards" aria-label="내 크루 카드와 내 카드">
        {/* 1) 내 크루 카드 — 크루 카드 느낌 */}
        <article
          data-testid="home-my-crew-card"
          className="panel relative flex flex-col overflow-hidden p-5 sm:p-6"
        >
          <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: `linear-gradient(90deg, ${crew.color}, #3b82f6)` }} />
          <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-sky-100 blur-3xl" />
          <div className="relative flex flex-1 flex-col">
            <div className="flex items-start gap-3">
              <CrewAvatar name={crew.name} color={crew.color} avatarUrl={crew.avatar_url ?? null} size={56} />
              <div className="min-w-0 flex-1">
                <div className="text-[10.5px] font-extrabold tracking-[0.2em] text-blue-600">MY CREW</div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h1 className="min-w-0 truncate text-[22px] font-extrabold tracking-tight text-slate-900 sm:text-[26px]">
                    {crew.name}
                  </h1>
                  {team && (
                    <span
                      className="rounded-full px-2.5 py-1 text-[11px] font-bold"
                      style={{ background: `${team.color}1f`, color: team.color }}
                    >
                      {team.name}
                    </span>
                  )}
                  {roleLabel && (
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
                      {roleLabel}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[12.5px] text-slate-500">{crew.tagline ?? "같이 달리는 사람들"}</p>
                <p className="mt-0.5 text-[12px] text-slate-600">
                  안녕하세요, <b className="font-bold text-slate-900">{member.name}</b>님
                  {team ? ` · 내 팀 ${team.name}` : " · 내 팀 미배정"}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="panel-soft px-3 py-2.5">
                <div className="text-[10.5px] font-bold text-slate-500">크루원</div>
                <div className="mt-0.5 text-[17px] font-extrabold text-slate-900">
                  {myEntry?.memberCount ?? members.length}명
                </div>
              </div>
              <div className="panel-soft px-3 py-2.5">
                <div className="text-[10.5px] font-bold text-slate-500">이번 달 크루</div>
                <div className="mt-0.5 text-[17px] font-extrabold text-blue-600">
                  {formatKm(myEntry?.monthlyKm ?? 0)}km
                </div>
              </div>
              <div className="panel-soft px-3 py-2.5">
                <div className="text-[10.5px] font-bold text-slate-500">이번 시즌 누적</div>
                <div className="mt-0.5 text-[17px] font-extrabold text-blue-600">
                  {formatKm(mySeasonKm)}km
                </div>
                <div className="mt-0.5 text-[10px] font-semibold text-slate-500">
                  {pending
                    ? "승인 후 대항전 참전"
                    : mySeasonRank
                      ? `우리 크루 ${mySeasonRank}위`
                      : entry
                        ? "이번 시즌 참전 중"
                        : "이번 시즌 미참전"}
                </div>
              </div>
            </div>

            {myEntry ? (
              <div className="mt-3 rounded-xl border border-sky-100 bg-sky-50/50 px-3.5 py-2.5">
                <MonthlyMileageGauge km={myEntry.monthlyKm} targetKm={myEntry.monthlyTargetKm} />
              </div>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-sky-100 pt-3">
              <CrewCodeReveal code={crew.invite_code} inviteLink={inviteLink} testIdPrefix="home-crew-code" />
              <span className="text-[11px] text-slate-400">우리 크루 안에서만 확인·복사할 수 있어요</span>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`/crews/${crew.id}/room`} className="btn-primary flex-1 !py-2.5 !text-[13px]">
                <IconChat className="h-4 w-4" />
                우리 크루방 가기
              </Link>
              <Link href="/lounge?tab=crews" className="btn-ghost flex-1 !py-2.5 !text-[13px]">
                🏟️ 다른 크루 구경
              </Link>
            </div>
          </div>
        </article>

        {/* 2) 내 카드 — 내 정보·대표 PB·이번 달 › 오늘 마일리지 */}
        <article
          data-testid="home-my-card"
          className="panel relative flex flex-col overflow-hidden p-5 sm:p-6"
        >
          <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-blue-50 blur-3xl" />
          <div className="relative flex flex-1 flex-col">
            <div className="flex items-start gap-3">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-sky-400 text-[20px] font-extrabold text-white shadow-[0_8px_20px_-10px_rgba(37,99,235,0.7)]">
                {member.name.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[10.5px] font-extrabold tracking-[0.2em] text-blue-600">MY CARD</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <h2 className="text-[22px] font-extrabold tracking-tight text-slate-900 sm:text-[24px]">
                    {member.name}
                  </h2>
                  {roleLabel && (
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10.5px] font-bold text-blue-700">
                      {roleLabel}
                    </span>
                  )}
                  {team && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[10.5px] font-bold"
                      style={{ background: `${team.color}1f`, color: team.color }}
                    >
                      {team.name}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[12px] text-slate-500">
                  {member.bio ? `“${member.bio}”` : "한 줄 소개는 /me에서 채울 수 있어요"}
                </p>
              </div>
            </div>

            <div
              data-testid="home-featured-pb"
              className="mt-4 rounded-2xl bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-400 px-4 py-3 text-white shadow-[0_12px_26px_-16px_rgba(37,99,235,0.75)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold tracking-wide text-blue-50">
                  🏅 대표 PB · {featuredPbLabel(featuredPb).toUpperCase()}
                </span>
                <Link
                  href="/me#profile"
                  className="rounded-full bg-white/20 px-2 py-0.5 text-[10.5px] font-bold text-white transition hover:bg-white/30"
                >
                  변경
                </Link>
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-[26px] leading-none font-extrabold tracking-tight sm:text-[30px]">
                  {myFeaturedPbValue ?? "-"}
                </span>
                <span className="text-[11.5px] font-bold text-blue-50">{featuredPbLabel(featuredPb)}</span>
              </div>
            </div>

            <div className="mt-3 rounded-2xl border border-sky-100 bg-sky-50/60 px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-500">
                <span>마일리지</span>
                <span className="text-slate-400">이번 달 › 오늘</span>
              </div>
              <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div>
                  <div className="text-[10.5px] font-bold text-slate-500">이번 달 마일리지</div>
                  <div data-testid="home-month-km" className="mt-0.5 text-[22px] leading-none font-extrabold text-blue-600">
                    {formatKm(monthKm)}
                    <span className="ml-0.5 text-[11.5px] font-bold text-slate-500">km</span>
                  </div>
                </div>
                <span className="text-[18px] font-extrabold text-sky-300" aria-hidden="true">
                  ›
                </span>
                <div className="text-right">
                  <div className="text-[10.5px] font-bold text-slate-500">오늘 마일리지</div>
                  <div data-testid="home-today-km" className="mt-0.5 text-[22px] leading-none font-extrabold text-emerald-600">
                    {formatKm(todayKm)}
                    <span className="ml-0.5 text-[11.5px] font-bold text-slate-500">km</span>
                  </div>
                </div>
              </div>
              <div className="mt-1.5 text-[11px] text-slate-500">
                {todayCount > 0
                  ? `✓ 오늘 ${todayCount}회 기록 완료`
                  : garminConnected
                    ? "가민 연동됨 · 오늘 기록 전"
                    : "오늘은 아직 기록이 없어요"}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/me#profile" className="btn-ghost flex-1 !py-2 !text-[12px]">
                🙋 프로필 · 대표 PB 설정
              </Link>
              <Link href="/me" className="btn-ghost flex-1 !py-2 !text-[12px]">
                <IconWatch className="h-4 w-4" />
                내 기록 / 가민 연동
              </Link>
            </div>
          </div>
        </article>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link href="/lounge" className="btn-ghost flex-1 !py-2.5 !text-[13px]">
          🏟️ 광장 가기
        </Link>
        <Link href="/board" className="btn-ghost flex-1 !py-2.5 !text-[13px]">
          <IconTrophy className="h-4 w-4" />
          대항전 보기
        </Link>
        <Link href="/hall" className="btn-ghost flex-1 !py-2.5 !text-[13px]">
          🏆 명예의 전당
        </Link>
      </div>

      {!hasAccount && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-[12px] text-slate-700">
          아직 아이디·비밀번호를 등록하지 않았어요.{" "}
          <Link href="/me#account" className="font-bold text-blue-700 hover:underline">
            내 기록에서 등록하기 →
          </Link>
        </div>
      )}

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
