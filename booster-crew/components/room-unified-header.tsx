import Link from "next/link";

import { CrewAvatar } from "@/components/crew-avatar";
import { CrewBadgeSummary } from "@/components/crew-badge-summary";
import { MonthlyMileageGauge, Sub3Badge } from "@/components/crew-card";
import { crewAchievementGlow } from "@/components/crew-card-utils";
import { CrewSettingsGear } from "@/components/crew-settings-gear";
import { FlipPhotoBack } from "@/components/flip-photo-back";
import { CompetitionStarButton } from "@/components/competition-star-button";
import { InstagramIconButton } from "@/components/instagram-link";
import { MemberAvatar } from "@/components/member-avatar";
import { RoomHeroFlip } from "@/components/room-hero-flip";
import { resolveSiteUrl } from "@/lib/site-url";
import type { CrewBadgeResult } from "@/lib/crew-badges";
import type { CrewDirectoryEntry } from "@/lib/crew-directory";
import type { RoomHeroExtras } from "@/lib/room-hero";

/**
 * 크루방 상단 통합 히어로 카드
 * · 홈·탐색 크루 카드와 같은 꾸미기(대표 색상 스트라이프·테두리/글씨체·목표 달성 글로우·뱃지)
 * · 은은한 크루 단체사진 커버 배경(있을 때) + 가독성 그라데이션 스크림
 * · 좌측 원형 대표사진·크루명·지역/활성·크루원 수 + 겹침 아바타 스택 + ● 오늘 N명 달림 펄스
 * · 우측(데스크톱) / 마일리지 아래(모바일) 미니 지표 3칸 — 지역 순위 · 이달 출석 · 크루 뱃지
 * · 이번 달 누적 마일리지 게이지 · 크루 목표 뱃지 · 다음 정기런 D-day 슬림 바
 * · 우측 상단 모서리 `↻` 아이콘 전용 버튼 → 3D 카드 플립, 뒷면에 크루 단체사진(커버) 풀블리드
 * · 크루장·운영진에게는 `↻` 바로 왼쪽에 `⚙` 설정 버튼(32×32) — 클릭 시 크루 코드·입장 링크·커버 사진 모달
 */
export function RoomUnifiedHeader({
  entry: e,
  crew,
  windowDays,
  pending,
  hero,
  crewBadges,
  canManage = false,
  isCompetitionCrew = false,
}: {
  entry: CrewDirectoryEntry;
  crew: { id: string; name: string; invite_code: string; approval_status?: string | null };
  windowDays: number;
  pending?: boolean;
  hero: RoomHeroExtras;
  crewBadges: CrewBadgeResult[];
  canManage?: boolean;
  /** 이 크루가 로그인 회원의 메인(대항전 대표) 크루인지 — 좌측 상단 별표(★/☆) */
  isCompetitionCrew?: boolean;
}) {
  const glow = crewAchievementGlow(e);
  const hasCover = Boolean(hero.coverImageUrl);
  const rankAlone = hero.regionCrewCount <= 1 && hero.regionRank === 1;
  const regionRankValue = rankAlone ? `${e.region} 1위` : `${hero.regionRank}위`;
  const regionRankSub = rankAlone
    ? `전국 ${hero.nationalRank}위 · ${hero.nationalCrewCount}크루`
    : `${e.region} ${hero.regionCrewCount}크루 · 전국 ${hero.nationalRank}위`;
  const regionRankTitle = `${e.region} ${hero.regionRank}위 / ${hero.regionCrewCount}크루 · 전국 ${hero.nationalRank}위 / ${hero.nationalCrewCount}크루 (이번 달 마일리지 기준)`;

  const stats = [
    {
      key: "region-rank",
      icon: "🏅",
      label: "지역 순위",
      value: regionRankValue,
      sub: regionRankSub,
      title: regionRankTitle,
      testId: "room-stat-region-rank",
    },
    {
      key: "monthly-attendance",
      icon: "✅",
      label: "이달 출석",
      value: `${hero.monthlyAttendanceCount}회`,
      sub: "정기런 출석 인정",
      title: "이번 달(KST) 정기런 출석 인정 총 횟수",
      testId: "room-stat-monthly-attendance",
    },
    {
      key: "member-badges",
      icon: "🎖️",
      label: "크루 뱃지",
      value: `총 ${hero.memberBadgeTotal}개`,
      sub: `크루원 ${e.memberCount}명 합계`,
      title: "크루원 전체가 획득한 뱃지 수 합계",
      testId: "room-stat-member-badges",
    },
  ];

  const run = hero.nextRegularRun;
  const runTitle = run
    ? [`다음 정기런`, `${run.weekdayLabel} ${run.dateShort}`, run.time ?? "", run.location ?? "", run.ddayLabel, `${run.signupCount}명 참여`]
        .filter(Boolean)
        .join(" · ")
    : undefined;

  return (
    <section
      data-testid="room-unified-header"
      data-has-cover={hasCover ? "true" : "false"}
      data-achieved-glow={glow ?? "false"}
      data-competition-crew={isCompetitionCrew ? "true" : "false"}
      className={`crew-card ${e.borderClass} ${glow ? `crew-card-glow crew-card-glow--${glow}` : ""} relative overflow-hidden [perspective:1600px]`}
    >
      <span
        className="absolute inset-x-0 top-0 z-10 h-1.5"
        style={{ background: `linear-gradient(90deg, ${e.color}, #3b82f6)` }}
        aria-hidden="true"
      />
      <RoomHeroFlip
        frontLeftAction={
          <CompetitionStarButton
            crewId={crew.id}
            isCompetitionCrew={isCompetitionCrew}
            testIdPrefix="room-hero-star"
          />
        }
        frontActions={
          <>
            <InstagramIconButton handle={e.instagramHandle} testId="room-header-instagram" />
            {canManage ? (
              <CrewSettingsGear
                crewId={crew.id}
                inviteCode={crew.invite_code}
                inviteLink={`${resolveSiteUrl()}/login?code=${crew.invite_code}`}
                coverUrl={hero.coverImageUrl ?? ""}
                testIdPrefix="room-hero-gear"
              />
            ) : null}
          </>
        }
        front={
          <>
      {hasCover ? (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true" data-testid="room-hero-cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={hero.coverImageUrl ?? ""}
            alt=""
            className="h-full w-full object-cover object-center"
          />
          <div className="room-hero-cover-scrim absolute inset-0" />
        </div>
      ) : (
        <>
          <div
            className="pointer-events-none absolute inset-x-0 top-1.5 h-28"
            style={{ background: `linear-gradient(135deg, ${e.color}22, transparent 72%)` }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-sky-200/25 blur-3xl"
            aria-hidden="true"
          />
        </>
      )}

      <div className="relative p-4 pt-12 sm:p-5 sm:pt-12">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <CrewAvatar name={e.name} color={e.color} avatarUrl={e.avatarUrl} size={64} />
            <div className="min-w-0 flex-1">
              <div className="min-w-0">
                <h1
                  className={`min-w-0 max-w-full overflow-visible pr-1.5 pb-0.5 leading-snug break-words text-[21px] font-extrabold tracking-tight text-slate-900 sm:text-[25px] ${e.fontClass}`}
                >
                  {e.name} 크루방
                </h1>
              </div>
              <p className={`mt-0.5 text-[12px] text-slate-500 ${e.fontClass}`}>
                {e.tagline ?? "공지 · 정기런 · 훈련인증을 이곳에 쌓아 둡니다"}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <div className="flex items-end gap-1.5" data-testid="room-header-members">
                  <span className="text-[18px] leading-none font-extrabold tabular-nums text-slate-900">
                    {e.memberCount}명
                  </span>
                  <span className="text-[11px] leading-none font-bold text-slate-400">크루원</span>
                </div>
                {hero.memberAvatars.length > 0 ? (
                  <div
                    className="flex items-center"
                    data-testid="room-header-avatar-stack"
                    title={hero.memberAvatars.map((m) => m.name).join(", ")}
                  >
                    <div className="flex -space-x-2">
                      {hero.memberAvatars.slice(0, 5).map((m, i) => (
                        <MemberAvatar
                          key={m.id}
                          name={m.name}
                          avatarUrl={m.avatarUrl}
                          size={24}
                          testId={`room-header-avatar-${i}`}
                        />
                      ))}
                      {hero.memberAvatars.length > 5 ? (
                        <span
                          data-testid="room-header-avatar-more"
                          className="inline-flex h-6 w-6 aspect-square shrink-0 items-center justify-center rounded-full bg-slate-100 p-0 text-[9.5px] leading-none font-extrabold text-slate-500 ring-2 ring-white"
                        >
                          +{hero.memberAvatars.length - 5}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
                {hero.todayRunnerCount > 0 ? (
                  <span
                    data-testid="room-today-runners"
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-1 text-[10.5px] leading-none font-extrabold text-emerald-700 ring-1 ring-emerald-200"
                  >
                    <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                      <span className="absolute inline-flex h-full w-full animate-live-pulse rounded-full bg-emerald-500" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    </span>
                    오늘 {hero.todayRunnerCount}명 달림
                  </span>
                ) : null}
                {e.sub3Count > 0 ? <Sub3Badge count={e.sub3Count} compact /> : null}
              </div>
            </div>
          </div>

          {/* 데스크톱 — 카드 우측 미니 지표 3칸 */}
          <div
            className="hidden w-[356px] shrink-0 grid-cols-3 gap-2 lg:grid"
            data-testid="room-hero-stats"
          >
            {stats.map((s) => (
              <div
                key={s.key}
                data-testid={s.testId}
                title={s.title}
                className="flex min-w-0 flex-col items-center justify-center rounded-2xl border border-sky-100/90 bg-white/80 px-2 py-2.5 text-center shadow-[0_8px_20px_-18px_rgba(37,99,235,0.55)] backdrop-blur-sm"
              >
                <span className="text-[10.5px] leading-none font-bold whitespace-nowrap text-slate-500">
                  {s.icon} {s.label}
                </span>
                <span className="mt-1.5 text-[17.5px] leading-none font-extrabold tracking-tight whitespace-nowrap text-slate-900 tabular-nums">
                  {s.value}
                </span>
                <span className="mt-1.5 w-full truncate text-[9.5px] leading-none font-semibold text-slate-400">
                  {s.sub}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 지역 · 활성 뱃지와 같은 줄, 맨 오른쪽 끝에 [커버 사진]·[크루 코드] */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="room-header-badge-row">
          <span className="rounded-full border border-sky-100 bg-white/85 px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap text-slate-600">
            📍 {e.regionCity ? `${e.region} ${e.regionCity}` : e.region}
            {(e.extraRegions ?? []).length > 0 ? ` 외 ${e.extraRegions.length}곳` : ""}
          </span>
          <span
            className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-extrabold whitespace-nowrap text-blue-700"
            title={`최근 ${windowDays}일 활동 기준`}
          >
            ⚡ 활성 {e.score}
          </span>
          {pending ? (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap text-amber-700">
              ⏳ 승인 대기
            </span>
          ) : null}
        </div>

        <div className="relative mt-4 rounded-2xl border border-sky-100 bg-white/85 px-3.5 py-3 backdrop-blur-sm">
          <MonthlyMileageGauge km={e.monthlyKm} targetKm={e.monthlyTargetKm} large />
        </div>

        {/* 모바일 390px — 마일리지 바 아래 슬림 3열 지표 */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 lg:hidden" data-testid="room-hero-stats-mobile">
          {stats.map((s) => (
            <div
              key={s.key}
              data-testid={`${s.testId}-mobile`}
              title={s.title}
              className="min-w-0 rounded-xl border border-sky-100 bg-white/85 px-1.5 py-2 text-center backdrop-blur-sm"
            >
              <div className="truncate text-[9.5px] leading-none font-bold text-slate-500">
                {s.icon} {s.label}
              </div>
              <div className="mt-1 truncate text-[13.5px] leading-none font-extrabold tracking-tight text-slate-900 tabular-nums">
                {s.value}
              </div>
            </div>
          ))}
        </div>

        <CrewBadgeSummary badges={crewBadges} testId="room-hero-badges" className="mt-3" />

        {/* 다음 정기런 D-day 슬림 1줄 바 — 없으면 일반 크루원 숨김, 크루장·운영진은 등록 링크만 */}
        {run ? (
          <Link
            href={`/crews/${crew.id}/training`}
            data-testid="room-next-regular-run"
            title={runTitle}
            className="mt-3 flex items-center gap-2 rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 via-sky-50/70 to-white px-3 py-2 text-[11.5px] font-bold text-slate-700 transition-colors hover:border-blue-300 hover:from-blue-100"
          >
            <span className="shrink-0 text-[13px] leading-none" aria-hidden="true">
              🏃
            </span>
            <span className="min-w-0 flex-1 truncate">
              <span className="font-extrabold text-blue-700">다음 정기런</span>
              <span className="mx-1 text-slate-300">·</span>
              {run.weekdayLabel} {run.dateShort}
              {run.time ? ` ${run.time}` : ""}
              {run.location ? ` ${run.location}` : ""}
            </span>
            <span className="shrink-0 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] leading-none font-extrabold text-white tabular-nums">
              {run.ddayLabel}
            </span>
            <span className="shrink-0 text-[10.5px] leading-none font-bold whitespace-nowrap text-slate-500">
              {run.signupCount}명 참여
            </span>
            <span className="hidden shrink-0 text-blue-500 sm:inline" aria-hidden="true">
              →
            </span>
          </Link>
        ) : canManage ? (
          <Link
            href={`/crews/${crew.id}/training`}
            data-testid="room-next-regular-run-empty"
            className="mt-3 inline-flex items-center gap-1 rounded-lg px-1 py-0.5 text-[11.5px] font-bold text-slate-500 transition-colors hover:text-blue-700"
          >
            🏃 다음 정기런 등록하기 →
          </Link>
        ) : null}
      </div>
          </>
        }
        back={
          hasCover ? (
            <FlipPhotoBack
              src={hero.coverImageUrl ?? ""}
              alt={`${e.name} 크루 단체사진`}
              testId="room-hero-back-cover"
            />
          ) : (
            <div
              data-testid="room-hero-back-empty"
              className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-sky-100 via-white to-blue-50 px-4 text-center"
            >
              <span className="text-[28px] leading-none" aria-hidden="true">
                🖼️
              </span>
              <p className="text-[13px] font-extrabold text-slate-700">등록된 커버 사진이 없어요</p>
              <p className="text-[11px] leading-relaxed font-semibold text-slate-500">
                크루 단체사진을 올리면 카드 뒷면에 크게 보입니다.
              </p>
            </div>
          )
        }
      />
    </section>
  );
}
