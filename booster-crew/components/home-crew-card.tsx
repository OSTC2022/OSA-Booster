import Link from "next/link";

import { CrewEmblem } from "@/components/crew-emblem";
import { CrewDdayPill } from "@/components/crew-dday-pill";
import { CrewBadgeSummary } from "@/components/crew-badge-summary";
import { MileageThemeBox, MonthlyMileageGauge, Sub3Badge } from "@/components/crew-card";
import { crewAchievementGlow } from "@/components/crew-card-utils";
import { CrewSettingsGear } from "@/components/crew-settings-gear";
import { CrewCardFlipBack } from "@/components/crew-card-flip-back";
import { CompetitionStarButton } from "@/components/competition-star-button";
import { InstagramIconButton } from "@/components/instagram-link";
import { MemberAvatar } from "@/components/member-avatar";
import { RoomHeroFlip } from "@/components/room-hero-flip";
import { cardBorderClass, cardFontClass } from "@/lib/card-styles";
import {
  CREW_CARD_MIN_HEIGHT_CLASS,
  crewCardGlowClass,
  crewCardTopBarBackground,
  parseCrewCardCustomization,
  resolveCrewCardCustomization,
} from "@/lib/crew-card-custom";
import { countEarnedCrewBadges, type CrewBadgeResult, type CrewBadgeStats } from "@/lib/crew-badges";
import type { CrewDirectoryEntry } from "@/lib/crew-directory";
import { resolveCrewEmblemDisplay } from "@/lib/crew-emblem-frames";
import type { SessionMembership } from "@/lib/crew-memberships";
import type { RoomHeroExtras } from "@/lib/room-hero";
import { resolveSiteUrl } from "@/lib/site-url";
import type { CrewRow, CrewTeamRow } from "@/lib/types";

export type HomeCrewCardView = {
  membership: SessionMembership;
  crew: CrewRow;
  entry: CrewDirectoryEntry | null;
  teams: CrewTeamRow[];
  hero: RoomHeroExtras;
  crewBadges: CrewBadgeResult[];
  /** 크루 미션 해금(마일리지 창 색상) 진행률용 — loadCrewBadges 실측 통계 */
  crewBadgeStats: CrewBadgeStats;
};

/** 홈 MY CREW 카드 1장 — 크루가 2개면 각 크루마다 이 카드를 렌더링한다 */
export function HomeCrewCard({
  view,
  index,
  total,
}: {
  view: HomeCrewCardView;
  index: number;
  total: number;
}) {
  const c = view.crew;
  const ms = view.membership;
  const entry = view.entry;
  const hero = view.hero;
  const crewBadges = view.crewBadges;
  const crewBadgeStats = view.crewBadgeStats;
  const team = view.teams.find((t) => t.id === ms.teamId) ?? null;
  const roleLabel = ms.role === "owner" ? "크루장" : ms.role === "manager" ? "운영진" : null;
  const borderClass = entry?.borderClass ?? cardBorderClass(c.card_border_style);
  const fontClass = entry?.fontClass ?? cardFontClass(c.card_font_style);
  const achievementGlow = entry ? crewAchievementGlow(entry) : null;
  // MY CREW 카드 꾸미기 — 크루 뱃지 해금 해석 후 상단 바·글로우·대표 뱃지에 반영
  // ⚙ 카드 꾸미기·크루원 공개 범위는 TTL 디렉터리 캐시 대신 이 요청의 최신 crews 행 값으로 덮어써 저장 직후 즉시 반영
  const cardCustom = resolveCrewCardCustomization(parseCrewCardCustomization(c.card_customization), {
    earnedBadges: countEarnedCrewBadges(crewBadges),
    memberCount: crewBadgeStats.memberCount,
    attendanceCount: crewBadgeStats.attendanceCount,
    totalKm: crewBadgeStats.totalKm,
  });
  const glow = crewCardGlowClass(cardCustom.glow) ? cardCustom.glow : achievementGlow;
  const glowClass = glow ? `crew-card-glow crew-card-glow--${glow}` : "";
  // 원형 엠블럼 테두리 — 저장된 업적 테두리 또는 기존 자동(TOP 3 골드 · 목표 달성 글로우 · 화이트)
  const emblemStatsEff = {
    memberCount: crewBadgeStats.memberCount,
    totalKm: crewBadgeStats.totalKm,
    regularRunCount: crewBadgeStats.regularRunCount,
    attendanceCount: crewBadgeStats.attendanceCount,
    earnedBadges: Math.max(countEarnedCrewBadges(crewBadges), entry?.emblemStats.earnedBadges ?? 0),
    scoreRank: entry?.emblemStats.scoreRank ?? null,
    totalCrews: entry?.emblemStats.totalCrews ?? null,
    ...(entry?.emblemStats.unlockAll ? { unlockAll: true } : {}),
  };
  const emblemHighlighted = (entry?.score ?? 0) > 0 && (emblemStatsEff.scoreRank ?? 99) <= 3;
  const emblemDisplay = resolveCrewEmblemDisplay({
    stored: entry?.emblemFrame ?? c.emblem_frame ?? null,
    stats: emblemStatsEff,
    highlighted: emblemHighlighted,
    glow: achievementGlow,
  });
  const isPendingCrew = (c.approval_status ?? "approved") !== "approved";
  const canManageCrew = ms.role === "owner" || ms.role === "manager";
  const memberCountValue = entry?.memberCount ?? hero.memberAvatars.length;
  const crewRegionKey = entry?.region ?? c.region;
  const crewRankAlone = hero.regionCrewCount <= 1 && hero.regionRank === 1;
  // ⚙ 크루 설정 — 표시 항목 ON/OFF (hidden 에 들어 있는 항목은 카드에서 숨김)
  const hideCrewItem = (id: string) => cardCustom.hidden.includes(id);
  const showRegion = !hideCrewItem("region");
  const memberVis = cardCustom.memberVisibility;
  const showMembersBlock = !hideCrewItem("members") && memberVis !== "hidden";
  const showMemberCount = showMembersBlock && (memberVis === "full" || memberVis === "avatars" || memberVis === "count");
  const showMemberAvatars =
    showMembersBlock && (memberVis === "full" || memberVis === "avatars") && hero.memberAvatars.length > 0;
  const crewRegionRankValue = crewRankAlone ? (showRegion ? `${crewRegionKey} 1위` : "1위") : `${hero.regionRank}위`;
  const crewRegionRankSub = crewRankAlone
    ? `전국 ${hero.nationalRank}위 · ${hero.nationalCrewCount}크루`
    : showRegion
      ? `${crewRegionKey} ${hero.regionCrewCount}크루 · 전국 ${hero.nationalRank}위`
      : `${hero.regionCrewCount}크루 · 전국 ${hero.nationalRank}위`;
  const crewHeroStats = [
    {
      key: "region-rank",
      hideKey: "regionRank",
      icon: "",
      label: "지역 순위",
      value: crewRegionRankValue,
      sub: crewRegionRankSub,
      title: `${showRegion ? `${crewRegionKey} ` : ""}${hero.regionRank}위 / ${hero.regionCrewCount}크루 · 전국 ${hero.nationalRank}위 / ${hero.nationalCrewCount}크루 (이번 달 마일리지 기준)`,
      testId: "home-crew-stat-region-rank",
    },
    {
      key: "monthly-attendance",
      hideKey: "attendance",
      icon: "",
      label: "이달 출석",
      value: `${hero.monthlyAttendanceCount}회`,
      sub: "정기런 출석 인정",
      title: "이번 달(KST) 정기런 출석 인정 총 횟수",
      testId: "home-crew-stat-monthly-attendance",
    },
    {
      key: "member-badges",
      hideKey: "badgeCount",
      icon: "",
      label: "크루 뱃지",
      value: `총 ${hero.memberBadgeTotal}개`,
      sub: memberVis === "hidden" ? "전체 합계" : `크루원 ${memberCountValue}명 합계`,
      title: "크루원 전체가 획득한 뱃지 수 합계",
      testId: "home-crew-stat-member-badges",
    },
  ];
  const visibleCrewHeroStats = crewHeroStats.filter((st) => !hideCrewItem(st.hideKey));
  const statGridCols =
    visibleCrewHeroStats.length >= 3 ? "grid-cols-3" : visibleCrewHeroStats.length === 2 ? "grid-cols-2" : "grid-cols-1";
  const inviteLink = `${resolveSiteUrl()}/login?code=${c.invite_code}`;

  return (
        <article
          data-testid={index === 0 ? "home-my-crew-card" : `home-my-crew-card-${index + 1}`}
          data-crew-id={c.id}
          data-crew-index={index}
          data-competition-crew={ms.isCompetitionCrew ? "true" : "false"}
          data-achieved-glow={achievementGlow ?? "false"}
          data-crew-glow={cardCustom.glow}
          data-crew-border={borderClass}
          data-crew-font={fontClass}
          data-has-cover={hero.coverImageUrl ? "true" : "false"}
          className={`crew-card ${borderClass} ${glowClass} relative flex w-full flex-1 flex-col overflow-hidden !p-0 [perspective:1600px]`}
        >
          <span
            className="absolute inset-x-0 top-0 z-10 h-1.5"
            style={{ background: crewCardTopBarBackground(cardCustom.topColor, c.color) }}
            aria-hidden="true"
            data-testid="home-my-crew-topbar"
          />
          <RoomHeroFlip
            testIdPrefix="home-my-crew"
            clickToFlip
            className="flex flex-1 flex-col"
            innerClassName="flex flex-1 flex-col"
            frontClassName="flex flex-1 flex-col"
            frontLeftAction={
              <CompetitionStarButton
                crewId={c.id}
                isCompetitionCrew={ms.isCompetitionCrew}
                testIdPrefix="home-crew-star"
              />
            }
            frontActions={
              <>
                <InstagramIconButton handle={c.instagram_handle} testId="home-my-crew-instagram" />
                {canManageCrew ? (
                  <CrewSettingsGear
                    crewId={c.id}
                    inviteCode={c.invite_code}
                    inviteLink={inviteLink}
                    coverUrl={hero.coverImageUrl ?? ""}
                    crewBadges={crewBadges}
                    crewName={c.name}
                    crewTagline={c.tagline ?? "같이 달리는 사람들"}
                    crewColor={c.color}
                    crewAvatarUrl={entry?.avatarUrl ?? c.avatar_url ?? null}
                    crewBorderClass={borderClass}
                    crewFontClass={fontClass}
                    cardCustomization={cardCustom}
                    monthlyKm={entry?.monthlyKm ?? 0}
                    monthlyTargetKm={entry?.monthlyTargetKm ?? 300}
                    mileageStats={{
                      memberCount: crewBadgeStats.memberCount,
                      attendanceCount: crewBadgeStats.attendanceCount,
                      totalKm: crewBadgeStats.totalKm,
                    }}
                    emblemFrame={entry?.emblemFrame ?? c.emblem_frame ?? null}
                    emblemStats={emblemStatsEff}
                    emblemHighlighted={emblemHighlighted}
                    emblemGlow={achievementGlow}
                    testIdPrefix="home-crew-gear"
                  />
                ) : null}
              </>
            }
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
                <div className={`relative flex flex-1 flex-col p-5 sm:p-6 ${CREW_CARD_MIN_HEIGHT_CLASS}`}>
                  {/* 상단 액션 행 — 좌상단 ★ 별 오른쪽 gap-2로 `MY CREW` 라벨 · 우측 `⚙`·`↻` 아이콘(32px) 자리 — MY CARD 와 픽셀 정렬 */}
                  <div
                    className="flex min-h-[30px] items-center pr-[44px] pl-[26px] sm:pl-[22px]"
                    data-testid="home-crew-action-row"
                  >
                    <div className="text-[10.5px] font-extrabold tracking-[0.2em] text-blue-600" data-testid="home-crew-label">
                      {total > 1 ? `MY CREW · 크루 ${index + 1}` : "MY CREW"}
                    </div>
                  </div>
                  <div className="mt-3 flex items-start gap-3">
                    <CrewEmblem
                      name={c.name}
                      color={c.color}
                      avatarUrl={entry?.avatarUrl ?? c.avatar_url ?? null}
                      visualId={emblemDisplay.visualId}
                      size={56}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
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
                            승인 대기
                          </span>
                        ) : null}
                      </div>
                      <p className={`mt-1 text-[12.5px] text-slate-500 ${fontClass}`}>{c.tagline ?? "같이 달리는 사람들"}</p>
                      {entry?.dday ? (
                        <div className="mt-1.5" data-testid="home-crew-dday-row">
                          <CrewDdayPill dday={entry.dday} testId="home-crew-dday" />
                        </div>
                      ) : null}

                      {/* 크루원 + 겹침 아바타 스택 + ● 오늘 N명 달림 (크루방 히어로 카드와 동일) */}
                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5" data-testid="home-crew-members" data-member-visibility={memberVis}>
                        {showMemberCount ? (
                        <div className="flex items-end gap-1.5">
                          <span className="text-[17px] leading-none font-extrabold tabular-nums text-slate-900">
                            {memberCountValue}
                          </span>
                          <span className="text-[11px] leading-none font-bold text-slate-400">크루원</span>
                        </div>
                        ) : null}
                        {showMemberAvatars ? (
                          <div
                            className="flex items-center"
                            data-testid="home-crew-avatar-stack"
                            title={memberVis === "full" ? hero.memberAvatars.map((m) => m.name).join(", ") : undefined}
                          >
                            <div className="flex -space-x-2">
                              {hero.memberAvatars.slice(0, 5).map((m, i) => (
                                <MemberAvatar
                                  key={m.id}
                                  name={m.name}
                                  avatarUrl={m.avatarUrl}
                                  frame={m.avatarFrame ?? null}
                                  size={24}
                                  testId={`home-crew-avatar-${i}`}
                                  hideName={memberVis !== "full"}
                                />
                              ))}
                              {hero.memberAvatars.length > 5 ? (
                                <span className="inline-flex h-6 w-6 aspect-square shrink-0 items-center justify-center rounded-full bg-slate-100 p-0 text-[9.5px] leading-none font-extrabold text-slate-500 ring-2 ring-white">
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
                        {!hideCrewItem("sub3") && entry && entry.sub3Count > 0 ? (
                          <Sub3Badge count={entry.sub3Count} compact />
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {!hideCrewItem("badges") ? (
                    <CrewBadgeSummary badges={crewBadges} pickedIds={cardCustom.badgeIds} testId="home-my-crew-badges" className="mt-3" />
                  ) : null}

                  {/* 하단 고정 블록 — 3칸 지표 → 마일리지 게이지 (mt-auto 로 카드 맨 바닥에 바짝 붙힘) */}
                  <div className="mt-auto pt-3" data-testid="home-crew-bottom">
                  {/* 미니 지표 3칸 — 지역 순위 · 이달 출석 · 크루 뱃지 (크루방 히어로 카드와 동일) */}
                  {visibleCrewHeroStats.length > 0 ? (
                  <div className={`grid ${statGridCols} gap-1.5`} data-testid="home-crew-stats">
                    {visibleCrewHeroStats.map((s) => (
                      <div
                        key={s.key}
                        data-testid={s.testId}
                        title={s.title}
                        className="min-w-0 rounded-xl border border-sky-100 bg-white/85 px-1.5 py-2 text-center backdrop-blur-sm"
                      >
                        <div className="truncate text-[9.5px] leading-none font-bold text-slate-500">
                          {s.label}
                        </div>
                        <div className="mt-1 truncate text-[14px] leading-none font-extrabold tracking-tight text-slate-900 tabular-nums">
                          {s.value}
                        </div>
                        <div className="mt-1 truncate text-[9px] leading-none font-semibold text-slate-400">{s.sub}</div>
                      </div>
                    ))}
                  </div>
                  ) : null}

                  {/* 마일리지 게이지 — 카드 제일 하단 (마일리지 창 색상 테마 적용) */}
                  {entry && !hideCrewItem("gauge") ? (
                    <MileageThemeBox
                      theme={cardCustom.mileageTheme}
                      href={`/crews/${c.id}/room?tab=mileage`}
                      linkTestId="home-my-crew-mileage-link"
                    >
                      <MonthlyMileageGauge
                        km={entry.monthlyKm}
                        targetKm={entry.monthlyTargetKm}
                        variant="simple"
                        theme={cardCustom.mileageTheme}
                      />
                    </MileageThemeBox>
                  ) : null}
                  </div>
                </div>
              </>
            }
            back={
              <CrewCardFlipBack
                crewId={c.id}
                coverUrl={hero.coverImageUrl}
                crewName={c.name}
                canManage={canManageCrew}
                testIdPrefix="home-my-crew"
              />
            }
          />
        </article>
  );
}
