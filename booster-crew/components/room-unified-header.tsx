import Link from "next/link";

import { CrewAvatar } from "@/components/crew-avatar";
import { CREW_BADGE_TONES, CrewStatsRow, MonthlyMileageGauge, Sub3Badge } from "@/components/crew-card";
import { CrewCodeReveal } from "@/components/crew-code-reveal";
import type { CrewDirectoryEntry } from "@/lib/crew-directory";

/**
 * 크루방 상단 통합 헤더 카드 1개
 * 왼쪽 원형 대표사진 + 크루명(크루방) + 지역/활성 + 인스타 스탯 + 우측 [크루 코드]·[글쓰기]
 * 바로 아래 이번 달 누적 마일리지 게이지 + 대표 뱃지(Sub-3 포함 중복 1개만)
 */
export function RoomUnifiedHeader({
  entry: e,
  crew,
  windowDays,
  canWrite,
  writeHref,
  pending,
}: {
  entry: CrewDirectoryEntry;
  crew: { id: string; name: string; invite_code: string; approval_status?: string | null };
  windowDays: number;
  canWrite: boolean;
  writeHref: string;
  pending?: boolean;
}) {
  return (
    <section
      data-testid="room-unified-header"
      className="panel relative overflow-hidden p-5 sm:p-6"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-28"
        style={{ background: `linear-gradient(135deg, ${e.color}33, transparent 72%)` }}
        aria-hidden="true"
      />
      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <CrewAvatar name={e.name} color={e.color} avatarUrl={e.avatarUrl} size={64} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h1 className={`min-w-0 truncate text-[21px] font-extrabold tracking-tight text-slate-900 sm:text-[25px] ${e.fontClass}`}>
                🏠 {e.name} 크루방
              </h1>
              <span className="rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                📍 {e.regionCity ? `${e.region} ${e.regionCity}` : e.region}
              </span>
              <span
                className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-extrabold text-blue-700"
                title={`최근 ${windowDays}일 활동 기준`}
              >
                ⚡ 활성 {e.score}
              </span>
              {pending ? (
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                  ⏳ 개설 승인 대기 중
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-[12px] text-slate-500">
              {e.tagline ?? "공지 · 정기런 · 훈련인증을 이곳에 쌓아 둡니다"}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <CrewStatsRow entry={e} size="lg" />
              {e.sub3Count > 0 ? <Sub3Badge count={e.sub3Count} compact /> : null}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <CrewCodeReveal
            code={crew.invite_code}
            testIdPrefix="room-crew-code"
            label="🔑 크루 코드"
            buttonClassName="btn-ghost !px-3 !py-2 !text-[12px]"
          />
          {canWrite ? (
            <Link href={writeHref} className="btn-primary !px-4 !py-2 !text-[12.5px]">
              ✏️ 글쓰기
            </Link>
          ) : (
            <span className="chip text-slate-600">크루원만 글쓰기 가능</span>
          )}
        </div>
      </div>

      <div className="relative mt-4 rounded-2xl border border-sky-100 bg-white/85 px-3.5 py-3">
        <MonthlyMileageGauge km={e.monthlyKm} targetKm={e.monthlyTargetKm} large />
      </div>

      {e.badges.length > 0 ? (
        <div className="relative mt-3 flex flex-wrap gap-1.5" data-testid="crew-badges">
          {e.badges.map((b) => (
            <span
              key={b.id}
              title={b.hint}
              data-testid={`crew-badge-${b.id}`}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${CREW_BADGE_TONES[b.tone]}`}
            >
              {b.icon} {b.label}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}
