import type { Metadata } from "next";
import Link from "next/link";

import { MemberNameButton } from "@/components/member-profile-modal";
import { OfficialRecordDelete } from "@/components/official-record-delete";
import { OfficialRecordForm } from "@/components/official-record-form";
import { ProofImageLink } from "@/components/proof-image-link";
import { getSession, isApprovedMember, isPlatformAdmin, isPendingCrewMember } from "@/lib/auth";
import { isoToKstDateKey } from "@/lib/kst";
import {
  AGE_GROUP_TABS,
  OFFICIAL_DISTANCES,
  normalizeAgeTab,
  normalizeOfficialDistance,
  type OfficialDistanceId,
} from "@/lib/official-records";
import { loadOfficialRecordsForDistance } from "@/lib/official-records-data";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "공식기록 랭킹" };

const RANKING_NOTICE =
  "공식 마라톤 대회 기록만 인정됩니다. 크루 소속 회원만 등록 가능하며, 허위 기록 적발 시 운영자에 의해 삭제될 수 있습니다.";

function RankBadge({ rank }: { rank: number }) {
  const style =
    rank === 1
      ? "bg-gradient-to-br from-gold-300 to-gold-500 text-slate-900"
      : rank === 2
        ? "bg-slate-300 text-slate-900"
        : rank === 3
          ? "bg-amber-500 text-white"
          : "bg-sky-50 text-slate-700";
  return (
    <span
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold ${style}`}
    >
      {rank}
    </span>
  );
}

function formatDateKey(dateKey: string | null): string {
  if (!dateKey) return "-";
  return dateKey.replace(/-/g, ".");
}

export default async function RankingPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string; age?: string }>;
}) {
  const sp = await searchParams;
  const distance: OfficialDistanceId = normalizeOfficialDistance(sp.event);
  const ageTab = normalizeAgeTab(sp.age);

  const session = await getSession();
  const member = session?.member ?? null;
  const crew = session?.crew ?? null;
  const isAdmin = isPlatformAdmin(member);
  const pending = isPendingCrewMember(session);

  // 이미 공식 랭킹에 1건 이상 등록한 회원은 등록 폼을 접어 두고 [+ 공식 기록 추가 등록]으로 펼친다
  let myRecordCount = 0;
  if (member) {
    const db = getDb();
    const { count } = await db
      .from("crew_official_records")
      .select("id", { count: "exact", head: true })
      .eq("member_id", member.id)
      .eq("status", "active");
    myRecordCount = count ?? 0;
  }

  const all = await loadOfficialRecordsForDistance(distance);

  const counts: Record<string, number> = { all: all.length };
  for (const tab of AGE_GROUP_TABS) {
    if (tab.id !== "all") counts[tab.id] = 0;
  }
  for (const r of all) {
    if (r.ageGroupId && r.ageGroupId in counts) counts[r.ageGroupId] += 1;
  }

  const rows = ageTab === "all" ? all : all.filter((r) => r.ageGroupId === ageTab);

  const canRegister = Boolean(
    member &&
      crew &&
      (crew.approval_status ?? "approved") === "approved" &&
      isApprovedMember(member),
  );
  let blockReason: string | null = null;
  if (member && !canRegister) {
    if (pending) blockReason = "현재 크루 가입 승인을 기다리는 중입니다. 승인 후 등록할 수 있습니다.";
    else if (!crew) blockReason = "현재 무소속 회원입니다. 크루에 가입(승인)되면 등록할 수 있습니다.";
    else blockReason = "소속 크루가 아직 정식 승인되지 않았습니다.";
  }

  const eventHref = (eventId: string) => `/ranking?event=${eventId}${ageTab !== "all" ? `&age=${ageTab}` : ""}`;
  const ageHref = (tabId: string) => `/ranking?event=${distance}${tabId !== "all" ? `&age=${tabId}` : ""}`;
  const activeEvent = OFFICIAL_DISTANCES.find((d) => d.id === distance) ?? OFFICIAL_DISTANCES[0];

  return (
    <div className="space-y-5" data-testid="ranking-page">
      {/* Hero */}
      <section className="panel relative overflow-hidden p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-sky-100 blur-3xl" />
        <div className="relative">
          <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-blue-600">
            OFFICIAL RECORD RANKING
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            🎽 공식기록 랭킹
          </h1>
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-slate-600">
            마라톤 대회에서 기록한 공식 기록을 종목별·연령대별로 겨루는 크루허브 개인 랭킹입니다.
            {activeEvent ? ` 지금은 ${activeEvent.label}(${activeEvent.name}) 순위를 보고 있습니다.` : ""}
          </p>

        </div>
      </section>

      {/* 안내 멘트 */}
      <section
        className="rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-[12.5px] font-semibold leading-relaxed text-blue-900"
        data-testid="ranking-notice"
      >
        ℹ️ {RANKING_NOTICE}
      </section>

      {/* 등록 폼 / 안내 */}
      <OfficialRecordForm
        key={distance}
        defaultDistance={distance}
        loggedIn={Boolean(member)}
        canRegister={canRegister}
        blockReason={blockReason}
        crewName={crew?.name ?? null}
        recordCount={myRecordCount}
        myCardPb={
          member
            ? {
                full: member.pb_full ?? null,
                half: member.pb_half ?? null,
                "10k": member.pb_10k ?? null,
                "5k": member.pb_5k ?? null,
              }
            : undefined
        }
      />

      {/* 종목 탭 */}
      <section className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="종목 선택">
          {OFFICIAL_DISTANCES.map((d) => {
            const active = d.id === distance;
            return (
              <Link
                key={d.id}
                href={eventHref(d.id)}
                role="tab"
                aria-selected={active}
                data-testid={`ranking-event-${d.id}`}
                className={`rounded-xl px-4 py-2 text-[13px] font-extrabold transition-colors ${
                  active ? "bg-blue-600 text-white shadow-sm" : "bg-sky-50 text-slate-600 hover:bg-sky-100"
                }`}
              >
                {d.label}
                <span className={`ml-1.5 text-[11px] font-bold ${active ? "text-blue-100" : "text-slate-400"}`}>
                  {d.km}km
                </span>
              </Link>
            );
          })}
        </div>

        {/* 연령대 탭 */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="연령대 선택">
          {AGE_GROUP_TABS.map((t) => {
            const active = t.id === ageTab;
            return (
              <Link
                key={t.id}
                href={ageHref(t.id)}
                role="tab"
                aria-selected={active}
                data-testid={`ranking-age-${t.id}`}
                className={`rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors ${
                  active
                    ? "bg-slate-900 text-white"
                    : "border border-sky-100 bg-white text-slate-600 hover:bg-sky-50"
                }`}
              >
                {t.label}
                <span className={`ml-1 ${active ? "text-slate-300" : "text-slate-400"}`}>{counts[t.id] ?? 0}</span>
              </Link>
            );
          })}
        </div>

        {/* 랭킹 테이블 */}
        <div className="mt-4 overflow-x-auto">
          {rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-sky-200 bg-sky-50/40 px-4 py-10 text-center" data-testid="ranking-empty">
              <p className="text-[14px] font-bold text-slate-800">
                아직 등록된 {activeEvent.label} 공식 기록이 없습니다.
              </p>
              <p className="mt-1 text-[12px] text-slate-500">
                {ageTab === "all" ? "첫 번째 공식 기록을 등록해 보세요." : "이 연령대에는 아직 등록된 기록이 없습니다."}
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[760px] border-collapse text-left" data-testid="ranking-table">
              <thead>
                <tr className="border-b border-sky-100 text-[11px] font-bold text-slate-500">
                  <th className="px-2 py-2.5 text-center">순위</th>
                  <th className="px-2 py-2.5">이름</th>
                  <th className="px-2 py-2.5">소속 크루</th>
                  <th className="px-2 py-2.5 text-center">연령대</th>
                  <th className="px-2 py-2.5 text-right">공식 기록</th>
                  <th className="px-2 py-2.5">대회명</th>
                  <th className="px-2 py-2.5 text-center">인증/등록일</th>
                  {isAdmin ? <th className="px-2 py-2.5 text-right">관리</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-50">
                {rows.map((r, i) => (
                  <tr key={r.id} data-testid="ranking-row" className="text-[13px] hover:bg-sky-50/60">
                    <td className="px-2 py-2.5 text-center">
                      <RankBadge rank={i + 1} />
                    </td>
                    <td className="px-2 py-2.5">
                      <MemberNameButton
                        memberId={r.memberId}
                        name={r.memberName}
                        className="font-bold text-slate-900"
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: r.crewColor }}>
                        <span className="h-2 w-2 rounded-full" style={{ background: r.crewColor }} />
                        {r.crewName}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                        {r.ageGroup}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <div className="font-mono text-[14px] font-extrabold text-blue-600">{r.timeLabel}</div>
                      <div className="font-mono text-[10.5px] text-slate-400">평균 {r.paceLabel}/km</div>
                    </td>
                    <td className="max-w-[220px] px-2 py-2.5">
                      <div className="truncate font-semibold text-slate-800">{r.raceName}</div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {r.proofUrl ? (
                          <a
                            href={r.proofUrl}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            data-testid={`ranking-proof-url-${r.id}`}
                            className="text-[10.5px] font-bold text-blue-600 underline"
                          >
                            🔗 기록 확인
                          </a>
                        ) : null}
                        {r.proofImageUrl ? (
                          <ProofImageLink
                            url={r.proofImageUrl}
                            testId={`ranking-proof-image-${r.id}`}
                            label="🖼️ 기록증"
                          />
                        ) : null}
                        {!r.proofUrl && !r.proofImageUrl && r.raceDate ? (
                          <div className="text-[10.5px] text-slate-400">대회일 {formatDateKey(r.raceDate)}</div>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700">
                        ✓ 공식
                      </span>
                      <div className="mt-0.5 text-[10.5px] text-slate-500">
                        {formatDateKey(isoToKstDateKey(r.createdAt))}
                      </div>
                    </td>
                    {isAdmin ? (
                      <td className="px-2 py-2.5 text-right">
                        <OfficialRecordDelete recordId={r.id} memberName={r.memberName} />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
          연령대는 회원 정보의 생년월일·성별로 KST 기준 만 나이를 자동 계산합니다. 연령대가 표시되지 않는 회원은
          &lsquo;전체&rsquo; 탭에만 집계됩니다.
        </p>
      </section>
    </div>
  );
}
