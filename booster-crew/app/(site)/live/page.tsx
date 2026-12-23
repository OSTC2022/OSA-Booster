import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LiveCreateRoom } from "@/components/live-create-room";
import { LiveDistanceChip, LiveStatusPill } from "@/components/live-badges";
import { getSession, isPendingCrewMember } from "@/lib/auth";
import { formatKoreanDate, todayKstDateKey } from "@/lib/kst";
import {
  SITE_KEYWORDS,
  SITE_LOCALE,
  SITE_NAME,
  SITE_NAME_EN,
  SITE_OG_IMAGE,
  SITE_OG_IMAGE_ALT,
  SITE_OG_IMAGE_HEIGHT,
  SITE_OG_IMAGE_WIDTH,
  SITE_URL,
} from "@/lib/site-brand";
import { loadLiveRoomList, loadUpcomingSharedMarathons } from "@/lib/live-tracking-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "대회 라이브 트래킹 · 응원방",
  description:
    "대회 배번과 통과 기록으로 러너의 예상 위치·완주 시각을 가족·친구와 함께 보며 응원하는 크루원 라이브 트래킹 응원방. 실측 통과 기록과 페이스 기반 예상 위치를 구분해 보여줘요.",
  keywords: [...SITE_KEYWORDS, "라이브 트래킹", "마라톤 응원", "배번 응원방"],
  alternates: { canonical: "/live" },
  openGraph: {
    title: `대회 라이브 트래킹 · 응원방 · ${SITE_NAME}`,
    description: "대회 배번과 통과 기록으로 러너의 예상 위치·완주 시각을 함께 보며 응원해요.",
    url: `${SITE_URL}/live`,
    siteName: SITE_NAME_EN,
    locale: SITE_LOCALE,
    type: "website",
    images: [
      {
        url: SITE_OG_IMAGE,
        width: SITE_OG_IMAGE_WIDTH,
        height: SITE_OG_IMAGE_HEIGHT,
        alt: SITE_OG_IMAGE_ALT,
      },
    ],
  },
};

const STEPS = [
  { title: "응원방 만들기", desc: "대회·거리·출발 시각 입력" },
  { title: "링크 공유", desc: "가족·친구에게 카톡·문자로" },
  { title: "배번 등록", desc: "러너 배번·목표 페이스 등록" },
];

export default async function LiveListPage() {
  const session = await getSession();
  if (isPendingCrewMember(session)) redirect("/home");

  const [rooms, races] = await Promise.all([loadLiveRoomList(), loadUpcomingSharedMarathons()]);
  const todayKey = todayKstDateKey();
  const loggedIn = Boolean(session);

  return (
    <div className="space-y-4 sm:space-y-5" data-testid="live-list-page">
      {/* 상단 안내 — 3단계 초간결 가이드 + 새 응원방 만들기 */}
      <section className="panel overflow-hidden p-4 sm:p-6" data-testid="live-hero">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-700">📡 라이브 트래킹</span>
              <span className="rounded-full bg-sky-50 px-2.5 py-1 text-slate-600">대회 응원방</span>
            </div>
            <h1 className="mt-2 text-[22px] leading-tight font-extrabold tracking-tight text-slate-900 sm:text-[28px]">
              🏃 대회 라이브 트래킹
            </h1>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-500 sm:text-[13px]">
              대회 배번과 통과 기록으로 러너의 <b className="text-slate-700">예상 위치</b>와{" "}
              <b className="text-slate-700">완주 시각</b>을 가족·친구와 함께 보며 응원해요.
            </p>
          </div>
          <div className="sm:pt-1">
            <LiveCreateRoom loggedIn={loggedIn} races={races} />
          </div>
        </div>

        {/* ① 응원방 만들기 → ② 가족·친구에게 링크 공유 → ③ 배번 등록 */}
        <ol className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-2" aria-label="라이브 트래킹 이용 3단계" data-testid="live-steps">
          {STEPS.map((step, idx) => (
            <li key={step.title} className="panel-soft flex items-center gap-1 px-1.5 py-2 sm:gap-2 sm:px-3 sm:py-2.5">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[10.5px] font-extrabold text-white sm:h-6 sm:w-6 sm:text-[11.5px]">
                {idx + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-[10.5px] leading-tight font-extrabold whitespace-nowrap text-slate-800 sm:text-[12.5px]">
                  {step.title}
                </span>
                <span className="hidden text-[10.5px] leading-tight font-semibold text-slate-500 sm:block">{step.desc}</span>
              </span>
            </li>
          ))}
        </ol>

        <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
          <span className="font-bold text-blue-600">실측</span>은 실제 통과 기록,{" "}
          <span className="font-bold text-slate-600">예상</span>은 최근 페이스로 계산한 위치예요. 휴대폰 GPS 실시간 추적은 준비 중이에요.
        </p>
      </section>

      {/* 응원방 목록 */}
      <section className="space-y-2.5" data-testid="live-room-list-section">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-[14px] font-extrabold text-slate-800">
            응원방 <span className="text-blue-600">{rooms.length}</span>
          </h2>
          <span className="text-[11px] font-bold text-slate-400">D-Day · LIVE · 종료</span>
        </div>

        {rooms.length === 0 ? (
          <div className="panel flex flex-col items-center gap-3 px-5 py-10 text-center" data-testid="live-empty">
            <div className="text-[30px]" aria-hidden="true">
              📡
            </div>
            <div>
              <div className="text-[14.5px] font-extrabold text-slate-800">아직 열린 응원방이 없어요</div>
              <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
                대회 이름과 배번만 등록하면 가족·친구가 링크 하나로<br className="hidden sm:block" /> 예상 위치와 완주 시각을 함께 볼 수 있어요.
              </p>
            </div>
            <LiveCreateRoom loggedIn={loggedIn} races={races} variant="empty" />
          </div>
        ) : (
          <ul className="grid gap-2.5" data-testid="live-room-list">
            {rooms.map(({ room, runnerCount, cheerCount }) => (
              <li key={room.id}>
                <Link
                  href={`/live/${room.share_code}`}
                  data-testid={`live-room-card-${room.share_code}`}
                  className="panel group flex items-center gap-3 p-3.5 transition hover:border-blue-300 hover:shadow-[0_18px_40px_-24px_rgba(37,99,235,0.4)] sm:p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <LiveStatusPill room={room} todayKey={todayKey} />
                      <LiveDistanceChip distanceKm={room.distance_km} />
                      <span className="text-[11px] font-bold text-slate-400">
                        러너 {runnerCount}명 · 응원 {cheerCount}
                      </span>
                    </div>
                    <h3 className="mt-1.5 truncate text-[15px] font-extrabold tracking-tight text-slate-900 group-hover:text-blue-700 sm:text-[16.5px]">
                      {room.title}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] font-semibold text-slate-500">
                      <span>
                        {formatKoreanDate(room.race_date)} {room.start_time} 출발
                      </span>
                      {room.course_gpx_json ? <span className="text-blue-600">🗺 코스 지도</span> : <span>📏 진행 레일</span>}
                    </div>
                  </div>
                  <span
                    className="shrink-0 text-[20px] leading-none text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-blue-500"
                    aria-hidden="true"
                  >
                    ›
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="px-1 text-center text-[10.5px] text-slate-400">
        공유 링크를 받은 사람은 로그인 없이도 응원방을 보고 응원을 남길 수 있어요.
      </p>
    </div>
  );
}
