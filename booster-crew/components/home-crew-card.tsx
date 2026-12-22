import Link from "next/link";

import { CrewAvatar } from "@/components/crew-avatar";
import { CrewBadgeSummary } from "@/components/crew-badge-summary";
import { MonthlyMileageGauge, Sub3Badge } from "@/components/crew-card";
import { crewAchievementGlow } from "@/components/crew-card-utils";
import { CrewCodeReveal } from "@/components/crew-code-reveal";
import { FlipPhotoBack } from "@/components/flip-photo-back";
import { InstagramBadge } from "@/components/instagram-link";
import { MemberAvatar } from "@/components/member-avatar";
import { RoomCoverEditor } from "@/components/room-cover-editor";
import { RoomHeroFlip } from "@/components/room-hero-flip";
import { SetCompetitionCrewButton } from "@/components/crew-competition-panel";
import { cardBorderClass, cardFontClass } from "@/lib/card-styles";
import type { CrewBadgeResult } from "@/lib/crew-badges";
import type { CrewDirectoryEntry } from "@/lib/crew-directory";
import type { SessionMembership } from "@/lib/crew-memberships";
import type { RoomHeroExtras } from "@/lib/room-hero";
import { formatKm } from "@/lib/format";
import { resolveSiteUrl } from "@/lib/site-url";
import type { CrewRow, CrewTeamRow } from "@/lib/types";

export type HomeCrewCardView = {
  membership: SessionMembership;
  crew: CrewRow;
  entry: CrewDirectoryEntry | null;
  teams: CrewTeamRow[];
  hero: RoomHeroExtras;
  crewBadges: CrewBadgeResult[];
};

/** 홈 MY CREW 카드 1장 — 크루가 2개면 각 크루마다 이 카드를 렌더링한다 */
export function HomeCrewCard({
  view,
  index,
  total,
  memberName,
}: {
  view: HomeCrewCardView;
  index: number;
  total: number;
  memberName: string;
}) {
  const c = view.crew;
  const ms = view.membership;
  const entry = view.entry;
  const hero = view.hero;
  const crewBadges = view.crewBadges;
  const team = view.teams.find((t) => t.id === ms.teamId) ?? null;
  const roleLabel = ms.role === "owner" ? "크루장" : ms.role === "manager" ? "운영진" : null;
  const borderClass = entry?.borderClass ?? cardBorderClass(c.card_border_style);
  const fontClass = entry?.fontClass ?? cardFontClass(c.card_font_style);
  const glow = entry ? crewAchievementGlow(entry) : null;
  const isPendingCrew = (c.approval_status ?? "approved") !== "approved";
  const canManageCrew = ms.role === "owner" || ms.role === "manager";
  const memberCountValue = entry?.memberCount ?? hero.memberAvatars.length;
  const crewRegionKey = entry?.region ?? c.region;
  const crewRankAlone = hero.regionCrewCount <= 1 && hero.regionRank === 1;
  const crewRegionRankValue = crewRankAlone ? `${crewRegionKey} 1위` : `${hero.regionRank}위`;
  const crewRegionRankSub = crewRankAlone
    ? `전국 ${hero.nationalRank}위 · ${hero.nationalCrewCount}크루`
    : `${crewRegionKey} ${hero.regionCrewCount}크루 · 전국 ${hero.nationalRank}위`;
  const crewHeroStats = [
    {
      key: "region-rank",
      icon: "🏅",
      label: "지역 순위",
      value: crewRegionRankValue,
      sub: crewRegionRankSub,
      title: `${crewRegionKey} ${hero.regionRank}위 / ${hero.regionCrewCount}크루 · 전국 ${hero.nationalRank}위 / ${hero.nationalCrewCount}크루 (이번 달 마일리지 기준)`,
      testId: "home-crew-stat-region-rank",
    },
    {
      key: "monthly-attendance",
      icon: "✅",
      label: "이달 출석",
      value: `${hero.monthlyAttendanceCount}회`,
      sub: "정기런 출석 인정",
      title: "이번 달(KST) 정기런 출석 인정 총 횟수",
      testId: "home-crew-stat-monthly-attendance",
    },
    {
      key: "member-badges",
      icon: "🎖️",
      label: "크루 뱃지",
      value: `총 ${hero.memberBadgeTotal}개`,
      sub: `크루원 ${memberCountValue}명 합계`,
      title: "크루원 전체가 획득한 뱃지 수 합계",
      testId: "home-crew-stat-member-badges",
    },
  ];
  const inviteLink = `${resolveSiteUrl()}/login?code=${c.invite_code}`;
  const mySeasonKm = entry?.seasonTotalKm ?? 0;
  const mySeasonRank = entry?.seasonRank ?? null;

  return (
        <article
          data-testid={index === 0 ? "home-my-crew-card" : `home-my-crew-card-${index + 1}`}
          data-crew-id={c.id}
          data-crew-index={index}
          data-competition-crew={ms.isCompetitionCrew ? "true" : "false"}
          data-achieved-glow={glow ?? "false"}
          data-crew-border={borderClass}
          data-crew-font={fontClass}
          data-has-cover={hero.coverImageUrl ? "true" : "false"}
          className={`crew-card ${borderClass} ${glow ? `crew-card-glow crew-card-glow--${glow}` : ""} relative flex w-full flex-1 flex-col overflow-hidden !p-0 [perspective:1600px]`}
        >
          <span
            className="absolute inset-x-0 top-0 z-10 h-1.5"
            style={{ background: `linear-gradient(90deg, ${c.color}, #3b82f6)` }}
            aria-hidden="true"
          />
          <RoomHeroFlip
            testIdPrefix="home-my-crew"
            className="flex flex-1 flex-col"
            innerClassName="flex flex-1 flex-col"
            frontClassName="flex flex-1 flex-col"
            flipAriaLabel="카드 뒤집기"
            flipTitle="뒤집어서 크루 단체사진(커버) 풀블리드로 보기"
            backAriaLabel="앞면으로 돌아가기"
            front={
              <>
                {/* 은은한 크루 단체사진 커버 + 가독성 스크림 (크루방 히어로 카드와 동일한 풍부한 스타일) */}
                {hero.coverImageUrl ? (
                  <div className="pointer-events-none absolute inset-0" aria-hidden="true" data-testid="home-my-crew-cover">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={hero.coverImageUrl}
                      alt=""
                      className="h-full w-full object-cover object-center"
                    />
                    <div className="room-hero-cover-scrim absolute inset-0" />
                  </div>
                ) : (
                  <>
                    <div
                      className="pointer-events-none absolute inset-x-0 top-1.5 h-28"
                      style={{ background: `linear-gradient(135deg, ${c.color}22, transparent 72%)` }}
                      aria-hidden="true"
                    />
                    <div className="pointer-events-none absolute -top-24 -right-20 h-56 w-56 rounded-full bg-sky-100 blur-3xl" aria-hidden="true" />
                  </>
                )}

                {/* MY CARD 와 동일한 패딩(p-5 / sm:p-6)·상단 액션 행(30px)으로 아바타·라인을 픽셀 단위 정렬 */}
                <div className="relative flex flex-1 flex-col p-5 sm:p-6">
                  {/* 상단 액션 행 — 우측 `↻` 아이콘 전용 플립 버튼(32px) 자리를 비워 두고 크루 코드·입장 링크를 오른쪽 정렬 */}
                  <div
                    className="flex min-h-[30px] items-center justify-end pr-[44px]"
                    data-testid="home-crew-action-row"
                  >
                    <CrewCodeReveal
                      code={c.invite_code}
                      inviteLink={inviteLink}
                      testIdPrefix="home-crew-code"
                      label="🔑 크루 코드"
                      linkLabel="🔗 입장 링크"
                      className="justify-end"
                      buttonClassName="inline-flex h-[30px] items-center rounded-lg border border-sky-200 bg-white/95 px-2.5 text-[11px] font-extrabold leading-none text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700"
                      linkButtonClassName="inline-flex h-[30px] items-center rounded-lg border border-sky-200 bg-white/95 px-2.5 text-[11px] font-extrabold leading-none text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-700"
                    />
                  </div>
                  <div className="mt-3 flex items-start gap-3">
                    <CrewAvatar name={c.name} color={c.color} avatarUrl={entry?.avatarUrl ?? c.avatar_url ?? null} size={56} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10.5px] font-extrabold tracking-[0.2em] text-blue-600" data-testid="home-crew-label">{total > 1 ? `MY CREW · 크루 ${index + 1}` : "MY CREW"}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Link
                          href={`/crews/${c.id}/room`}
                          data-testid="home-my-crew-name-link"
                          title="우리 크루방으로 이동"
                          className={`min-w-0 max-w-full truncate text-[22px] font-extrabold tracking-tight text-slate-900 transition-colors hover:text-blue-700 hover:underline sm:text-[24px] ${fontClass}`}
                        >
                          {c.name}
                        </Link>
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
                        {isPendingCrew ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-extrabold text-amber-800">
                            ⏳ 승인 대기
                          </span>
                        ) : null}
                        {ms.isCompetitionCrew ? (
                          <span
                            data-testid={`home-crew-competition-badge-${c.id}`}
                            className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-extrabold text-amber-800 ring-1 ring-amber-300"
                          >
                            🏆 대항전 대표
                          </span>
                        ) : (
                          <SetCompetitionCrewButton crewId={c.id} testIdPrefix="home-set-competition" label="🏆 대항전 대표로 변경" />
                        )}
                      </div>
                      {total > 1 && !ms.isCompetitionCrew ? (
                        <p className="mt-0.5 text-[10px] font-semibold text-slate-400">
                          대항전·챌린지 기록은 선택한 대표 크루 1곳에만 집계돼요
                        </p>
                      ) : null}
                      <p className={`mt-1 text-[12.5px] text-slate-500 ${fontClass}`}>{c.tagline ?? "같이 달리는 사람들"}</p>
                      <p className="mt-0.5 text-[12px] text-slate-600">
                        안녕하세요, <b className="font-bold text-slate-900">{memberName}</b>님
                        {team ? ` · 내 팀 ${team.name}` : " · 내 팀 미배정"}
                      </p>

                      {/* 크루원 + 겹침 아바타 스택 + ● 오늘 N명 달림 (크루방 히어로 카드와 동일) */}
                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5" data-testid="home-crew-members">
                        <div className="flex items-end gap-1.5">
                          <span className="text-[17px] leading-none font-extrabold tabular-nums text-slate-900">
                            {memberCountValue}명
                          </span>
                          <span className="text-[11px] leading-none font-bold text-slate-400">크루원</span>
                        </div>
                        {hero.memberAvatars.length > 0 ? (
                          <div
                            className="flex items-center"
                            data-testid="home-crew-avatar-stack"
                            title={hero.memberAvatars.map((m) => m.name).join(", ")}
                          >
                            <div className="flex -space-x-2">
                              {hero.memberAvatars.slice(0, 5).map((m, i) => (
                                <MemberAvatar
                                  key={m.id}
                                  name={m.name}
                                  avatarUrl={m.avatarUrl}
                                  size={24}
                                  testId={`home-crew-avatar-${i}`}
                                />
                              ))}
                              {hero.memberAvatars.length > 5 ? (
                                <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-100 px-1 text-[9.5px] font-extrabold text-slate-500 ring-2 ring-white">
                                  +{hero.memberAvatars.length - 5}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        ) : null}
                        {hero.todayRunnerCount > 0 ? (
                          <span
                            data-testid="home-crew-today-runners"
                            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-1 text-[10.5px] leading-none font-extrabold text-emerald-700 ring-1 ring-emerald-200"
                          >
                            <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                              <span className="absolute inline-flex h-full w-full animate-live-pulse rounded-full bg-emerald-500" />
                              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            </span>
                            오늘 {hero.todayRunnerCount}명 달림
                          </span>
                        ) : null}
                        {entry && entry.sub3Count > 0 ? <Sub3Badge count={entry.sub3Count} compact /> : null}
                      </div>
                      {c.instagram_handle ? (
                        <div className="mt-1.5">
                          <InstagramBadge handle={c.instagram_handle} testId="home-my-crew-instagram" stopPropagation />
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {entry ? (
                    <div className="relative mt-4 rounded-2xl border border-sky-100 bg-white/85 px-3.5 py-3 backdrop-blur-sm">
                      <MonthlyMileageGauge km={entry.monthlyKm} targetKm={entry.monthlyTargetKm} />
                    </div>
                  ) : null}

                  {/* 미니 지표 3칸 — 지역 순위 · 이달 출석 · 크루 뱃지 (크루방 히어로 카드와 동일) */}
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5" data-testid="home-crew-stats">
                    {crewHeroStats.map((s) => (
                      <div
                        key={s.key}
                        data-testid={s.testId}
                        title={s.title}
                        className="min-w-0 rounded-xl border border-sky-100 bg-white/85 px-1.5 py-2 text-center backdrop-blur-sm"
                      >
                        <div className="truncate text-[9.5px] leading-none font-bold text-slate-500">
                          {s.icon} {s.label}
                        </div>
                        <div className="mt-1 truncate text-[14px] leading-none font-extrabold tracking-tight text-slate-900 tabular-nums">
                          {s.value}
                        </div>
                        <div className="mt-1 truncate text-[9px] leading-none font-semibold text-slate-400">{s.sub}</div>
                      </div>
                    ))}
                  </div>

                  {/* 지역 · 시즌 한 줄 + (크루장·운영진만) 커버 사진 편집 */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5" data-testid="home-crew-meta-row">
                    <span className="rounded-full border border-sky-100 bg-white/85 px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap text-slate-600">
                      📍 {entry?.regionCity ? `${entry.region} ${entry.regionCity}` : (entry?.region ?? c.region)}
                      {(entry?.extraRegions ?? []).length > 0 ? ` 외 ${(entry?.extraRegions ?? []).length}곳` : ""}
                    </span>
                    <span className="rounded-full border border-sky-100 bg-white/85 px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap text-slate-600">
                      🏁 이번 시즌 {formatKm(mySeasonKm)}km{mySeasonRank ? ` · ${mySeasonRank}위` : ""}
                    </span>
                    {canManageCrew ? (
                      <span className="ml-auto inline-flex shrink-0">
                        <RoomCoverEditor
                          crewId={c.id}
                          hasCover={Boolean(hero.coverImageUrl)}
                          testIdPrefix="home-crew"
                        />
                      </span>
                    ) : null}
                  </div>

                  <CrewBadgeSummary badges={crewBadges} testId="home-my-crew-badges" className="mt-2.5" />
                </div>
              </>
            }
            back={
              hero.coverImageUrl ? (
                <FlipPhotoBack
                  src={hero.coverImageUrl}
                  alt={`${c.name} 크루 단체사진`}
                  testId="home-my-crew-back-cover"
                />
              ) : (
                <div
                  data-testid="home-my-crew-back-empty"
                  className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-sky-100 via-white to-blue-50 px-4 text-center"
                >
                  <span className="text-[28px] leading-none" aria-hidden="true">
                    🖼️
                  </span>
                  <p className="text-[13px] font-extrabold text-slate-700">등록된 커버 사진이 없어요</p>
                  <p className="text-[11px] leading-relaxed font-semibold text-slate-500">
                    크루장·운영진이 크루 단체사진을 올리면 카드 뒷면에 크게 보입니다.
                  </p>
                  {canManageCrew ? (
                    <span className="mt-1 inline-flex">
                      <RoomCoverEditor
                        crewId={c.id}
                        hasCover={false}
                        testIdPrefix="home-crew-back"
                        label="📷 커버 사진 등록"
                      />
                    </span>
                  ) : null}
                </div>
              )
            }
          />
        </article>
  );
}
