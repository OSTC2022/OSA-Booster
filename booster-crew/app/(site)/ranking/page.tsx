import type { Metadata } from "next";
import Link from "next/link";

import { MemberNameButton } from "@/components/member-profile-modal";
import { OfficialRecordDelete } from "@/components/official-record-delete";
import { OfficialRecordForm } from "@/components/official-record-form";
import { OpenOfficialRecordButton } from "@/components/open-official-record-button";
import { ProofImageLink } from "@/components/proof-image-link";
import { RankingFilterBar, type RankingCounts } from "@/components/ranking-filter-bar";
import { getSession, isApprovedMember, isPlatformAdmin, isPendingCrewMember } from "@/lib/auth";
import { isoToKstDateKey } from "@/lib/kst";
import {
  AGE_GROUP_TABS,
  OFFICIAL_DISTANCES,
  REGION_FILTER_ALL,
  REGION_FILTER_OPTIONS,
  normalizeAgeTab,
  normalizeGenderTab,
  normalizeOfficialDistance,
  normalizeRegionFilter,
  provinceShortLabel,
  type GenderTabId,
  type OfficialDistanceId,
} from "@/lib/official-records";
import {
  loadOfficialRecords,
  sortOfficialRecordsByTime,
  type OfficialRecordView,
} from "@/lib/official-records-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "공식기록 랭킹",
  description: "전국 러닝 크루 회원들의 공식 마라톤 대회 기록(Full · Half · 10K · 5K) 랭킹 — 나이대·성별·지역별 순위를 확인해 보세요.",
  alternates: { canonical: "/ranking" },
};

const PAGE_SIZE = 100;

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

function genderText(gender: OfficialRecordView["gender"]): string | null {
  return gender === "male" ? "남성" : gender === "female" ? "여성" : null;
}

export default async function RankingPage({
  searchParams,
}: {
  searchParams: Promise<{
    event?: string;
    age?: string;
    gender?: string;
    region?: string;
    scope?: string;
    page?: string;
    me?: string;
  }>;
}) {
  const sp = await searchParams;
  const distance: OfficialDistanceId = normalizeOfficialDistance(sp.event);
  const ageTab = normalizeAgeTab(sp.age);
  const genderTab: GenderTabId = normalizeGenderTab(sp.gender);
  const regionFilter = normalizeRegionFilter(sp.region);
  const scope: "all" | "crew" = sp.scope === "crew" ? "crew" : "all";
  const showMe = sp.me === "1";

  // 로그인 세션과 활성 공식기록 전체를 병렬로 불러와 종목별 필터·카운트를 메모리에서 계산 (추가 쿼리 없음)
  const [session, all] = await Promise.all([getSession(), loadOfficialRecords({ includeDeleted: false })]);
  const member = session?.member ?? null;
  const crew = session?.crew ?? null;
  const myCrewId = crew?.id ?? null;
  const isAdmin = isPlatformAdmin(member);
  const pending = isPendingCrewMember(session);
  const myTotalCount = member ? all.filter((r) => r.memberId === member.id && r.status === "active").length : 0;

  const passScope = (r: OfficialRecordView) => scope === "all" || (myCrewId !== null && r.crewId === myCrewId);
  const passAge = (r: OfficialRecordView) => ageTab === "all" || r.ageGroupId === ageTab;
  const passGender = (r: OfficialRecordView) => genderTab === "all" || r.gender === genderTab;
  const passRegion = (r: OfficialRecordView) =>
    regionFilter === REGION_FILTER_ALL || r.crewProvinces.includes(regionFilter);
  const passEvent = (r: OfficialRecordView, d: string) => r.distance === d;

  const filtered = sortOfficialRecordsByTime(
    all.filter(
      (r) => passEvent(r, distance) && passScope(r) && passAge(r) && passGender(r) && passRegion(r),
    ),
  );
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const parsedPage = Number.parseInt(sp.page ?? "1", 10);
  const page = Math.min(Math.max(1, Number.isFinite(parsedPage) ? parsedPage : 1), totalPages);
  const startIdx = (page - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(startIdx, startIdx + PAGE_SIZE);
  const podiumRows = page === 1 ? filtered.slice(0, 3) : [];
  const listRows = page === 1 ? pageRows.slice(3) : pageRows;
  const listStartRank = page === 1 ? 4 : startIdx + 1;

  const myIdx = member ? filtered.findIndex((r) => r.memberId === member.id) : -1;
  const myRank = myIdx >= 0 ? myIdx + 1 : null;
  const myRecord = myIdx >= 0 ? filtered[myIdx] : null;
  const myPage = myRank ? Math.ceil(myRank / PAGE_SIZE) : null;

  // 필터별 카운트 — 해당 필터를 제외한 나머지 조건을 적용한 수
  const eventPool = all.filter((r) => passScope(r) && passAge(r) && passGender(r) && passRegion(r));
  const eventCounts: Record<string, number> = {};
  for (const d of OFFICIAL_DISTANCES) {
    eventCounts[d.id] = eventPool.filter((r) => r.distance === d.id).length;
  }
  const scopePool = all.filter((r) => passEvent(r, distance) && passAge(r) && passGender(r) && passRegion(r));
  const scopeCounts = {
    all: scopePool.length,
    crew: myCrewId ? scopePool.filter((r) => r.crewId === myCrewId).length : 0,
  };
  const agePool = all.filter((r) => passEvent(r, distance) && passScope(r) && passGender(r) && passRegion(r));
  const ageCounts: Record<string, number> = { all: agePool.length };
  for (const t of AGE_GROUP_TABS) {
    if (t.id !== "all") ageCounts[t.id] = agePool.filter((r) => r.ageGroupId === t.id).length;
  }
  const genderPool = all.filter((r) => passEvent(r, distance) && passScope(r) && passAge(r) && passRegion(r));
  const genderCounts: Record<string, number> = {
    all: genderPool.length,
    male: genderPool.filter((r) => r.gender === "male").length,
    female: genderPool.filter((r) => r.gender === "female").length,
  };
  const regionPool = all.filter((r) => passEvent(r, distance) && passScope(r) && passAge(r) && passGender(r));
  const regionCounts: Record<string, number> = {};
  for (const opt of REGION_FILTER_OPTIONS) {
    regionCounts[opt.id] = regionPool.filter((r) => r.crewProvinces.includes(opt.id)).length;
  }
  const counts: RankingCounts = {
    event: eventCounts,
    scope: scopeCounts,
    age: ageCounts,
    gender: genderCounts,
    region: regionCounts,
  };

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

  const activeEvent = OFFICIAL_DISTANCES.find((d) => d.id === distance) ?? OFFICIAL_DISTANCES[0];

  function rankingHref(opts: { page?: number } = {}): string {
    const p = new URLSearchParams();
    p.set("event", distance);
    if (scope === "crew") p.set("scope", "crew");
    if (ageTab !== "all") p.set("age", ageTab);
    if (genderTab !== "all") p.set("gender", genderTab);
    if (regionFilter !== "all") p.set("region", regionFilter);
    const pg = opts.page ?? 1;
    if (pg > 1) p.set("page", String(pg));
    return `/ranking?${p.toString()}`;
  }
  const myRankHref = myRank && myPage ? `${rankingHref({ page: myPage })}&me=1#my-rank-row` : "#";

  const podiumItems = [
    { row: podiumRows[1], rank: 2 },
    { row: podiumRows[0], rank: 1 },
    { row: podiumRows[2], rank: 3 },
  ].filter((item): item is { row: OfficialRecordView; rank: number } => Boolean(item.row));

  return (
    <div className="space-y-5" data-testid="ranking-page">
      {/* Hero — 광장 히어로와 동일하게 우측 상단에 [+ 기록 등록] 정렬 (누르면 하단 등록 창이 열림) */}
      <section className="panel relative overflow-hidden p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-sky-100 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-blue-600">
              OFFICIAL RECORD RANKING
            </span>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              🎽 공식기록 랭킹
            </h1>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-slate-600">
              전국 크루원 모두의 공식 마라톤 대회 기록을 종목·나이대·성별·활동 지역별로 겨루는 크루허브 개인전
              랭킹입니다. 1~3위는 포디움으로, 4위부터는 100명 단위 랭킹 리스트로 보여 줍니다.
              {activeEvent ? ` 지금은 ${activeEvent.label}(${activeEvent.name}) 순위를 보고 있습니다.` : ""}
            </p>
          </div>
          <div className="shrink-0">
            <OpenOfficialRecordButton />
          </div>
        </div>
      </section>

      {/* 안내 멘트 */}
      <section
        className="rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-[12.5px] font-semibold leading-relaxed text-blue-900"
        data-testid="ranking-notice"
      >
        ℹ️ {RANKING_NOTICE}
      </section>

      {/* 내 랭킹 요약 + [내 랭킹 바로가기] */}
      {member ? (
        <section
          data-testid="ranking-my-rank"
          className="flex flex-col gap-2.5 rounded-2xl border border-blue-200 bg-white px-4 py-3 shadow-soft sm:flex-row sm:items-center sm:justify-between"
        >
          {myRecord && myRank && myPage ? (
            <>
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold text-blue-600">🙋 내 랭킹 · 현재 필터 기준</div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[13px] font-bold text-slate-800">
                  <span data-testid="ranking-my-position" className="text-[19px] font-extrabold text-blue-700">
                    {myRank}위
                  </span>
                  <span className="text-[12px] font-semibold text-slate-500">/ 총 {total}명</span>
                  <span className="font-mono text-[14px] font-extrabold text-slate-900">{myRecord.timeLabel}</span>
                  <span className="truncate text-[12px] text-slate-500">{myRecord.raceName}</span>
                  <span className="text-[11px] font-semibold text-slate-400">
                    · {myPage}페이지 ({startIdxOf(myPage, total)})
                  </span>
                </div>
              </div>
              <Link
                href={myRankHref}
                data-testid="ranking-my-rank-link"
                className="btn-primary shrink-0 !px-4 !py-2 !text-[12.5px]"
              >
                📍 내 랭킹 바로가기
              </Link>
            </>
          ) : (
            <div className="text-[12.5px] font-semibold text-slate-600" data-testid="ranking-my-rank-empty">
              {myTotalCount === 0
                ? "아직 등록한 공식 기록이 없습니다. 상단 [＋ 기록 등록]으로 첫 기록을 등록해 보세요."
                : "현재 필터 조건에는 내 공식 기록이 없습니다. 필터를 바꾸거나 다른 종목을 확인해 보세요."}
            </div>
          )}
        </section>
      ) : null}

      {/* 다중 필터 — 범위 · 종목 · 나이대 · 성별 · 지역 */}
      <RankingFilterBar
        distance={distance}
        scope={scope}
        age={ageTab}
        gender={genderTab}
        region={regionFilter}
        hasCrew={Boolean(myCrewId)}
        myCrewName={crew?.name ?? null}
        counts={counts}
      />

      {/* 포디움 (1~3위) */}
      {podiumItems.length > 0 ? (
        <section
          data-testid="ranking-podium"
          aria-label={`${activeEvent.label} TOP 3 포디움`}
          className="grid grid-cols-3 items-end gap-2 sm:gap-3"
        >
          {podiumItems.map(({ row, rank }) => {
            const isMine = Boolean(member && row.memberId === member.id);
            const isTarget = isMine && showMe && myRank === rank;
            const medal = rank === 1 ? "🥇" : rank === 2 ? "🥈" : "🥉";
            const cardTone =
              rank === 1
                ? "border-amber-300 bg-gradient-to-b from-amber-50 via-white to-white pt-5 pb-5 sm:pt-6 sm:pb-7"
                : rank === 2
                  ? "border-slate-200 bg-gradient-to-b from-slate-50 to-white mt-5 pt-4 pb-4 sm:mt-7"
                  : "border-orange-200 bg-gradient-to-b from-orange-50 to-white mt-5 pt-4 pb-4 sm:mt-7";
            const highlight = isTarget
              ? "ring-2 ring-blue-500 ring-offset-2 ring-offset-sky-50"
              : isMine
                ? "ring-1 ring-blue-300"
                : "";
            return (
              <article
                key={row.id}
                id={isMine && myRank === rank ? "my-rank-row" : undefined}
                data-testid={`ranking-podium-${rank}`}
                data-member-id={row.memberId}
                className={`relative flex min-w-0 flex-col items-center rounded-2xl border px-2 pt-4 pb-4 text-center shadow-soft sm:px-4 ${cardTone} ${highlight}`}
              >
                <div className="flex flex-col items-center">
                  <span className={rank === 1 ? "text-[30px] leading-none" : "text-[24px] leading-none"} aria-hidden>
                    {medal}
                  </span>
                  <span
                    className={`mt-1 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold ${
                      rank === 1
                        ? "bg-amber-200 text-amber-900"
                        : rank === 2
                          ? "bg-slate-200 text-slate-700"
                          : "bg-orange-200 text-orange-800"
                    }`}
                  >
                    {rank}위
                  </span>
                </div>
                <div className="mt-1.5 flex max-w-full items-center justify-center">
                  <MemberNameButton
                    memberId={row.memberId}
                    name={row.memberName}
                    className={`max-w-full truncate ${rank === 1 ? "text-[15px]" : "text-[13.5px]"} font-extrabold text-slate-900`}
                    showAvatar={false}
                  />
                </div>
                <span
                  className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-[10.5px] font-bold"
                  style={{ color: row.crewColor }}
                >
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: row.crewColor }} />
                  <span className="truncate">{row.crewName}</span>
                </span>
                <div
                  className={`mt-1.5 font-mono leading-none font-extrabold tracking-tight text-blue-600 ${
                    rank === 1 ? "text-[22px] sm:text-[26px]" : "text-[18px] sm:text-[21px]"
                  }`}
                >
                  {row.timeLabel}
                </div>
                <div className="mt-1.5 w-full truncate text-[10.5px] font-semibold text-slate-600" title={row.raceName}>
                  {row.raceName}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center justify-center gap-x-1.5 text-[10px] text-slate-400">
                  <span className="rounded-full bg-sky-50 px-1.5 py-0.5 font-bold text-slate-500">{row.ageGroup}</span>
                  {genderText(row.gender) ? (
                    <span className="rounded-full bg-sky-50 px-1.5 py-0.5 font-bold text-slate-500">
                      {genderText(row.gender)}
                    </span>
                  ) : null}
                  {row.crewRegion ? (
                    <span className="rounded-full bg-sky-50 px-1.5 py-0.5 font-bold text-slate-500">
                      {provinceShortLabel(row.crewRegion)}
                    </span>
                  ) : null}
                </div>
              </article>
            );
          })}
        </section>
      ) : null}

      {/* 랭킹 리스트 (4위~ · 100명 단위 페이지) */}
      <section id="ranking-list" className="panel scroll-mt-20 p-4 sm:p-5" data-testid="ranking-list-section">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14px] font-extrabold text-slate-900">
            📋 {activeEvent.label} 랭킹 리스트
            <span className="ml-1.5 text-[11.5px] font-bold text-slate-500">총 {total}명</span>
          </h2>
          {total > 0 ? (
            <span className="text-[11px] font-semibold text-slate-400">
              {page === 1 && podiumRows.length > 0
                ? `1~3위 포디움 · 4위~${Math.min(page * PAGE_SIZE, total)}위 리스트`
                : `${startIdx + 1}~${Math.min(page * PAGE_SIZE, total)}위`}
            </span>
          ) : null}
        </div>

        <div className="mt-3 overflow-x-auto">
          {total === 0 ? (
            <div
              className="rounded-xl border border-dashed border-sky-200 bg-sky-50/40 px-4 py-10 text-center"
              data-testid="ranking-empty"
            >
              <p className="text-[14px] font-bold text-slate-800">
                {scope === "crew"
                  ? "우리 크루에는 아직 이 조건의 공식 기록이 없습니다."
                  : `아직 등록된 ${activeEvent.label} 공식 기록이 없습니다.`}
              </p>
              <p className="mt-1 text-[12px] text-slate-500">
                {scope === "crew"
                  ? "범위를 [전체 회원]으로 바꾸거나 우리 크루원의 공식 기록을 등록해 보세요."
                  : "상단 [＋ 기록 등록]을 눌러 첫 번째 공식 기록을 등록해 보세요."}
              </p>
            </div>
          ) : listRows.length === 0 ? (
            <div
              className="rounded-xl border border-dashed border-sky-200 bg-sky-50/40 px-4 py-8 text-center text-[12.5px] font-semibold text-slate-500"
              data-testid="ranking-no-list-rows"
            >
              {page === 1
                ? "1~3위까지 모두 포디움에 올라 있습니다."
                : "이 페이지에는 해당하는 순위가 없습니다."}
            </div>
          ) : (
            <table className="w-full min-w-[860px] border-collapse text-left" data-testid="ranking-table">
              <thead>
                <tr className="border-b border-sky-100 text-[11px] font-bold text-slate-500">
                  <th className="px-2 py-2.5 text-center">순위</th>
                  <th className="px-2 py-2.5">이름</th>
                  <th className="px-2 py-2.5">소속 크루</th>
                  <th className="px-2 py-2.5">지역</th>
                  <th className="px-2 py-2.5 text-center">나이대 · 성별</th>
                  <th className="px-2 py-2.5 text-right">공식 기록</th>
                  <th className="px-2 py-2.5">대회명</th>
                  <th className="px-2 py-2.5 text-center">인증/등록일</th>
                  {isAdmin ? <th className="px-2 py-2.5 text-right">관리</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-50">
                {listRows.map((r, i) => {
                  const rank = listStartRank + i;
                  const isMine = Boolean(member && r.memberId === member.id);
                  const isTarget = isMine && showMe && myRank === rank;
                  return (
                    <tr
                      key={r.id}
                      id={isMine && myRank === rank ? "my-rank-row" : undefined}
                      data-testid="ranking-row"
                      data-rank={rank}
                      data-member-id={r.memberId}
                      data-mine={isMine ? "true" : "false"}
                      className={`text-[13px] transition-colors ${
                        isTarget
                          ? "bg-blue-100/80 ring-2 ring-inset ring-blue-400"
                          : isMine
                            ? "bg-blue-50/70"
                            : "hover:bg-sky-50/60"
                      }`}
                    >
                      <td className="px-2 py-2.5 text-center">
                        <RankBadge rank={rank} />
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
                      <td className="px-2 py-2.5">
                        {r.crewRegion ? (
                          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                            {provinceShortLabel(r.crewRegion)}
                            {r.crewProvinces.length > 1 ? ` 외 ${r.crewProvinces.length - 1}` : ""}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                          {r.ageGroup}
                        </span>
                        {genderText(r.gender) ? (
                          <span className="ml-1 text-[11px] font-bold text-slate-500">{genderText(r.gender)}</span>
                        ) : null}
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
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* 100명 단위 페이지네이션 */}
        {totalPages > 1 ? (
          <nav
            aria-label="랭킹 페이지"
            data-testid="ranking-pagination"
            className="mt-4 flex flex-wrap items-center justify-center gap-1.5"
          >
            {page > 1 ? (
              <Link
                href={`${rankingHref({ page: page - 1 })}#ranking-list`}
                data-testid="ranking-page-prev"
                className="rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-[12px] font-extrabold text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-700"
              >
                ← 이전
              </Link>
            ) : null}
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => {
              const from = (p - 1) * PAGE_SIZE + 1;
              const to = Math.min(p * PAGE_SIZE, total);
              const isActive = p === page;
              return (
                <Link
                  key={p}
                  href={`${rankingHref({ page: p })}#ranking-list`}
                  data-testid={`ranking-page-${p}`}
                  aria-current={isActive ? "page" : undefined}
                  className={`rounded-lg px-2.5 py-1.5 text-[12px] font-extrabold transition-colors ${
                    isActive
                      ? "bg-blue-600 text-white shadow-sm"
                      : "border border-sky-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
                  }`}
                >
                  {from}–{to}위
                </Link>
              );
            })}
            {page < totalPages ? (
              <Link
                href={`${rankingHref({ page: page + 1 })}#ranking-list`}
                data-testid="ranking-page-next"
                className="rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-[12px] font-extrabold text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-700"
              >
                다음 →
              </Link>
            ) : null}
          </nav>
        ) : null}

        <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
          연령대는 회원 정보의 생년월일·성별로 KST 기준 만 나이를 자동 계산합니다. 성별은 주민등록번호 뒷자리 1자리(1·3
          남성, 2·4 여성) 기준이며, 지역은 소속 크루의 대표·추가 활동 지역(시/도) 기준입니다. 연령대·성별이 입력되지 않은
          회원은 &lsquo;전체&rsquo;에서만 집계됩니다.
        </p>
      </section>

      {/* 공식 기록 등록 — 기본 닫힘 · 상단 [+ 기록 등록]을 누르면 이 하단 창이 열린다 */}
      <OfficialRecordForm
        key={distance}
        defaultDistance={distance}
        loggedIn={Boolean(member)}
        canRegister={canRegister}
        blockReason={blockReason}
        crewName={crew?.name ?? null}
        recordCount={myTotalCount}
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
    </div>
  );
}

function startIdxOf(page: number, total: number): string {
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  return `${from}~${to}위`;
}
