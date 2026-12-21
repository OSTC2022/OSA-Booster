import Link from "next/link";

import { AutoRefresh } from "@/components/auto-refresh";
import { MemberNameButton } from "@/components/member-profile-modal";
import { getCurrentSeason, getSeasonLogs } from "@/lib/data";
import { formatDuration, formatKm, formatKm2 } from "@/lib/format";
import { diffDateKeys, formatKoreanDate, formatShortDate, todayKstDateKey } from "@/lib/kst";
import {
  CATEGORY_EMOJI,
  CATEGORY_LABELS,
  isActivityCategory,
  toRuleConfig,
} from "@/lib/rules";
import { buildCrewStats, buildMemberStats, type CrewSeasonStats } from "@/lib/stats";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow, CrewMileageLogRow, CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";

function RankBadge({ rank }: { rank: number }) {
  const style =
    rank === 1
      ? "bg-gradient-to-br from-gold-300 to-gold-500 text-night-950"
      : rank === 2
        ? "bg-slate-300 text-night-950"
        : rank === 3
          ? "bg-ember-400 text-night-950"
          : "bg-white/8 text-slate-300";
  return (
    <span
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-extrabold ${style}`}
    >
      {rank}
    </span>
  );
}

function CrewBar({ pct, color }: { pct: number; color: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-white/8">
      <div
        className="h-full rounded-full transition-all"
        style={{ width: `${Math.min(100, Math.max(pct > 0 ? 4 : 0, pct))}%`, background: color }}
      />
    </div>
  );
}

function CrewRankingRow({
  rank,
  stat,
  value,
  maxValue,
  valueLabel,
}: {
  rank: number;
  stat: CrewSeasonStats;
  value: number;
  maxValue: number;
  valueLabel: string;
}) {
  const pct = maxValue > 0 ? (value / maxValue) * 100 : 0;
  return (
    <Link
      href={`/crews/${stat.crew.id}`}
      className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-white/5"
    >
      <RankBadge rank={rank} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[14px] font-bold text-white group-hover:text-ember-300">
            {stat.crew.name}
          </span>
          <span className="shrink-0 font-mono text-[13px] font-bold text-gold-300">
            {valueLabel}
          </span>
        </div>
        <div className="mt-1.5">
          <CrewBar pct={pct} color={stat.crew.color} />
        </div>
        <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
          <span>크루원 {stat.memberCount}명</span>
          <span>·</span>
          <span>총 {formatKm(stat.totalKm)}km</span>
          <span>·</span>
          <span>1인 평균 {formatKm(stat.avgPerMemberKm)}km</span>
        </div>
      </div>
    </Link>
  );
}

export default async function HomePage() {
  const db = getDb();
  const today = todayKstDateKey();
  const current = await getCurrentSeason();
  const season = current?.season ?? null;
  const entries = current?.entries ?? [];

  const [{ data: crewsData }, { data: membersData }] = await Promise.all([
    db.from("crews").select("*").order("created_at", { ascending: true }),
    db.from("crew_members").select("id, crew_id, name, team_id").order("created_at", { ascending: true }),
  ]);
  const crews = (crewsData as CrewRow[]) ?? [];
  const members = (membersData as Pick<CrewMemberRow, "id" | "crew_id" | "name" | "team_id">[]) ?? [];
  const logs = season ? await getSeasonLogs(season) : [];

  const crewStats = buildCrewStats({ crews, entries, members, logs });
  const participating = crewStats
    .filter((s) => s.entry !== null)
    .sort((a, b) => b.totalKm - a.totalKm || b.avgPerMemberKm - a.avgPerMemberKm);

  const byAvg = [...participating].sort(
    (a, b) => b.avgPerMemberKm - a.avgPerMemberKm || b.totalKm - a.totalKm,
  );
  const maxTotal = participating[0]?.totalKm ?? 0;
  const maxAvg = byAvg[0]?.avgPerMemberKm ?? 0;

  const topRunners = buildMemberStats({ members, logs }).slice(0, 5);
  const recentLogs = logs.slice(0, 12);
  const memberById = new Map(members.map((m) => [m.id, m]));
  const crewById = new Map(crews.map((c) => [c.id, c]));

  const rules = season ? toRuleConfig(season) : null;
  const daysLeft = season ? diffDateKeys(today, season.end_date) : null;
  const seasonLen = season ? diffDateKeys(season.start_date, season.end_date) + 1 : 1;
  const elapsed = season ? diffDateKeys(season.start_date, today) + 1 : 0;
  const seasonPct = Math.min(100, Math.max(0, (elapsed / seasonLen) * 100));

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="panel relative overflow-hidden p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-ember-500/20 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tracking-wide">
              <span className="rounded-full bg-ember-500/15 px-2.5 py-1 text-ember-300">
                CREW BATTLE
              </span>
              {season ? (
                <span className="rounded-full bg-white/8 px-2.5 py-1 text-slate-300">
                  {formatKoreanDate(season.start_date)} ~ {formatKoreanDate(season.end_date)}
                </span>
              ) : null}
              <AutoRefresh />
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
              {season ? season.name : "크루허브 · 크루대항전"}
            </h1>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-slate-300 sm:text-[14px]">
              크루허브는 러닝 크루들이 모여 한 시즌 동안 달린 거리로 겨루는 크루대항전 플랫폼입니다. 크루 총 누적 거리와 1인당 평균 거리
              두 가지 랭킹으로 공정하게 비교하고, 크루 안에서는 A팀 vs B팀 팀전을 벌입니다.
            </p>
          </div>
          {season && (
            <div className="flex shrink-0 items-center gap-3">
              <div className="panel-soft px-4 py-3 text-center">
                <div className="text-[11px] font-semibold text-slate-400">시즌 종료까지</div>
                <div className="mt-0.5 text-2xl font-extrabold text-gold-300">
                  {daysLeft !== null && daysLeft >= 0 ? `D-${daysLeft}` : daysLeft === -1 ? "종료" : `+${Math.abs(daysLeft ?? 0)}일`}
                </div>
              </div>
              <div className="panel-soft px-4 py-3 text-center">
                <div className="text-[11px] font-semibold text-slate-400">참전 크루</div>
                <div className="mt-0.5 text-2xl font-extrabold text-white">{participating.length}개</div>
              </div>
            </div>
          )}
        </div>

        {season && rules && (
          <div className="relative mt-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-ember-500 to-gold-400"
                  style={{ width: `${seasonPct}%` }}
                />
              </div>
              <span className="shrink-0 text-[11px] font-semibold text-slate-400">
                시즌 {Math.round(seasonPct)}% 진행
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="chip">
                인정 종목{" "}
                {rules.allowedTypes.length === 0
                  ? "없음"
                  : rules.allowedTypes
                      .map((t) => (isActivityCategory(t) ? CATEGORY_LABELS[t] : t))
                      .join(" · ")}
              </span>
              <span className="chip">최소 거리 {rules.minDistanceKm}km</span>
              <span className="chip">일일 최대 인정 {rules.dailyMaxKm}km</span>
              <span className="chip">주말 {rules.weekendBonusMultiplier}배 보너스</span>
              <span className="chip text-slate-400">크루별 룰 조정 가능</span>
            </div>
          </div>
        )}
      </section>

      {!season ? (
        <section className="panel p-8 text-center">
          <p className="text-[15px] font-bold text-white">진행 중인 시즌이 없습니다.</p>
          <p className="mt-1 text-[13px] text-slate-400">
            운영자가 시즌을 열면 여기에 크루 랭킹이 표시됩니다.
          </p>
        </section>
      ) : participating.length === 0 ? (
        <section className="panel p-8 text-center">
          <p className="text-[15px] font-bold text-white">이번 시즌에 참전한 크루가 아직 없습니다.</p>
          <p className="mt-1 text-[13px] text-slate-400">
            크루 관리 화면에서 시즌에 참전하면 여기에 랭킹이 올라갑니다.
          </p>
          <Link href="/login" className="btn-primary mt-4">
            크루 개설 / 참여하기
          </Link>
        </section>
      ) : (
        <>
          {/* 크루 랭킹 2종 */}
          <section className="grid gap-4 lg:grid-cols-2">
            <div className="panel p-5">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[15px] font-extrabold text-white">🏆 총 누적 거리 랭킹</h2>
                <span className="text-[11px] text-slate-400">참전 크루 총 인정 거리</span>
              </div>
              <div className="space-y-0.5">
                {participating.map((stat, i) => (
                  <CrewRankingRow
                    key={stat.crew.id}
                    rank={i + 1}
                    stat={stat}
                    value={stat.totalKm}
                    maxValue={maxTotal}
                    valueLabel={`${formatKm(stat.totalKm)} km`}
                  />
                ))}
              </div>
            </div>

            <div className="panel p-5">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[15px] font-extrabold text-white">⚖️ 1인당 평균 거리 랭킹</h2>
                <span className="text-[11px] text-slate-400">총 거리 ÷ 크루원 수</span>
              </div>
              <div className="space-y-0.5">
                {byAvg.map((stat, i) => (
                  <CrewRankingRow
                    key={stat.crew.id}
                    rank={i + 1}
                    stat={stat}
                    value={stat.avgPerMemberKm}
                    maxValue={maxAvg}
                    valueLabel={`${formatKm(stat.avgPerMemberKm)} km`}
                  />
                ))}
              </div>
            </div>
          </section>

          {/* 크루 카드 */}
          <section>
            <div className="mb-3 flex items-end justify-between">
              <h2 className="text-[15px] font-extrabold text-white">참전 크루</h2>
              <span className="text-[11px] text-slate-400">크루를 누르면 팀전·크루원 랭킹이 보입니다</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {participating.map((stat, i) => (
                <Link
                  key={stat.crew.id}
                  href={`/crews/${stat.crew.id}`}
                  className="panel group relative overflow-hidden p-4 transition-transform hover:-translate-y-0.5"
                >
                  <div
                    className="absolute inset-x-0 top-0 h-1"
                    style={{ background: stat.crew.color }}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-400">#{i + 1}</span>
                    <span
                      className="inline-flex h-6 items-center rounded-full px-2 text-[10px] font-bold"
                      style={{ background: `${stat.crew.color}22`, color: stat.crew.color }}
                    >
                      {stat.crew.name}
                    </span>
                  </div>
                  <div className="mt-3 text-[17px] font-extrabold text-white group-hover:text-ember-300">
                    {stat.crew.name}
                  </div>
                  <div className="mt-0.5 line-clamp-1 text-[12px] text-slate-400">
                    {stat.crew.tagline ?? "러닝 크루"}
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <div className="text-[10px] font-semibold text-slate-400">총 누적 거리</div>
                      <div className="text-2xl font-extrabold text-gold-300">
                        {formatKm(stat.totalKm)}
                        <span className="ml-0.5 text-[12px] font-bold text-slate-400">km</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] font-semibold text-slate-400">1인 평균</div>
                      <div className="text-[15px] font-bold text-white">
                        {formatKm(stat.avgPerMemberKm)}km
                      </div>
                    </div>
                  </div>
                  {stat.targetKm ? (
                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                        <span>팀 목표 {formatKm(stat.targetKm)}km</span>
                        <span className="font-bold text-ember-300">
                          {Math.round(stat.achievementPct ?? 0)}%
                        </span>
                      </div>
                      <CrewBar pct={stat.achievementPct ?? 0} color={stat.crew.color} />
                    </div>
                  ) : null}
                  <div className="mt-3 flex items-center gap-3 text-[11px] text-slate-400">
                    <span>크루원 {stat.memberCount}명</span>
                    <span>·</span>
                    <span>달린 기록 {stat.runCount}개</span>
                    <span>·</span>
                    <span>뛴 사람 {stat.activeMemberCount}명</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* 피드 + 개인 랭킹 */}
          <section className="grid gap-4 lg:grid-cols-5">
            <div className="panel p-5 lg:col-span-3">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[15px] font-extrabold text-white">🔥 최근 러닝 피드</h2>
                <span className="text-[11px] text-slate-400">가민 자동 인증 · 직접 입력</span>
              </div>
              {recentLogs.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-slate-400">
                  아직 기록이 없습니다. 첫 러닝을 올려 보세요!
                </p>
              ) : (
                <ul className="divide-y divide-white/6">
                  {recentLogs.map((log: CrewMileageLogRow) => {
                    const member = memberById.get(log.member_id);
                    const crew = crewById.get(log.crew_id);
                    const garmin = log.source === "garmin";
                    return (
                      <li key={log.id} className="flex items-center gap-3 py-3">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base"
                          style={{ background: `${crew?.color ?? "#ff6a2a"}22` }}
                        >
                          {isActivityCategory(log.activity_type)
                            ? CATEGORY_EMOJI[log.activity_type]
                            : "🏃"}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px]">
                            {member ? (
                              <MemberNameButton memberId={member.id} name={member.name} className="font-bold text-white" />
                            ) : (
                              <span className="font-bold text-white">크루원</span>
                            )}
                            {crew && (
                              <span className="text-[11px]" style={{ color: crew.color }}>
                                {crew.name}
                              </span>
                            )}
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                garmin
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : "bg-amber-500/15 text-amber-300"
                              }`}
                            >
                              {garmin ? "⌚ 가민 자동 인증" : "✍️ 직접 입력"}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-slate-400">
                            {formatShortDate(log.activity_date)} ·{" "}
                            {isActivityCategory(log.activity_type)
                              ? CATEGORY_LABELS[log.activity_type]
                              : log.activity_type}
                            {log.duration_seconds ? ` · ${formatDuration(log.duration_seconds)}` : ""}
                            {log.memo ? ` · ${log.memo}` : ""}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-[14px] font-bold text-gold-300">
                            +{formatKm2(log.credited_km)}km
                          </div>
                          {Number(log.distance_km) !== Number(log.credited_km) && (
                            <div className="text-[10px] text-slate-500">
                              원거리 {formatKm2(log.distance_km)}km
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="panel p-5 lg:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[15px] font-extrabold text-white">🥇 개인 마일리지 TOP 5</h2>
              </div>
              {topRunners.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-slate-400">기록이 없습니다.</p>
              ) : (
                <ol className="space-y-2">
                  {topRunners.map((stat, i) => {
                    const crew = crewById.get(stat.member.crew_id);
                    return (
                      <li key={stat.member.id} className="flex items-center gap-3">
                        <RankBadge rank={i + 1} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-bold text-white">
                            <MemberNameButton memberId={stat.member.id} name={stat.member.name} className="max-w-full truncate font-bold text-white" />
                          </div>
                          <div className="text-[11px]" style={{ color: crew?.color ?? "#94a3b8" }}>
                            {crew?.name ?? "크루"} · {stat.runCount}회
                          </div>
                        </div>
                        <span className="font-mono text-[13px] font-bold text-gold-300">
                          {formatKm(stat.totalKm)}km
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}

              <div className="mt-5 rounded-xl border border-ember-500/25 bg-ember-500/8 p-4">
                <div className="text-[13px] font-extrabold text-ember-200">
                  {"\uD83D\uDC63"} 가민 시계만 차면 자동으로 올라갑니다
                </div>
                <p className="mt-1 text-[12px] leading-relaxed text-slate-300">
                  가민 시계에 저장한 러닝이 크루대항전 룰에 맞춰 자동 인증됩니다. 가민이 없어도 직접
                  입력으로 참여할 수 있어요.
                </p>
                <Link href="/login" className="btn-primary mt-3 w-full !py-2.5 !text-[13px]">
                  참여하기
                </Link>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
