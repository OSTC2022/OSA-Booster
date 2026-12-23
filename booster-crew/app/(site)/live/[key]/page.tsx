import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import LiveRoomClient from "@/components/live-room";
import { getSession } from "@/lib/auth";
import { formatKoreanDate } from "@/lib/kst";
import { distanceShortLabel, roomStatusLabel } from "@/lib/live-tracking";
import { canManageLiveRoom, liveNowMs, loadLiveRoomBundle } from "@/lib/live-tracking-data";
import {
  SITE_NAME,
  SITE_NAME_EN,
  SITE_LOCALE,
  SITE_OG_IMAGE,
  SITE_OG_IMAGE_ALT,
  SITE_OG_IMAGE_HEIGHT,
  SITE_OG_IMAGE_WIDTH,
  SITE_URL,
} from "@/lib/site-brand";

export const dynamic = "force-dynamic";

const getBundle = cache(async (key: string) => loadLiveRoomBundle(key));

type PageProps = { params: Promise<{ key: string }> };

/** 공유 링크(share_code)·id 모두 이 경로로 열린다 — 카톡·문자 미리보기용 OpenGraph 메타 포함 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { key } = await params;
  const bundle = await getBundle(key);
  if (!bundle) {
    return {
      title: "대회 라이브 트래킹",
      description: "크루원 대회 라이브 트래킹 응원방을 찾을 수 없습니다.",
      alternates: { canonical: "/live" },
    };
  }
  const { room, runners } = bundle;
  const dist = distanceShortLabel(room.distance_km);
  const dateLabel = formatKoreanDate(room.race_date);
  const status = roomStatusLabel(room.status);
  const ogTitle = `${room.title} · ${dist} 라이브 트래킹`;
  const description = `${dateLabel} ${room.start_time} 출발 · ${dist} · ${status} — 실측 통과 기록과 페이스 기반 예상 위치로 ${
    runners.length > 0 ? `러너 ${runners.length}명을` : "러너를"
  } 함께 응원해요.`;
  const url = `${SITE_URL}/live/${room.share_code}`;
  return {
    title: ogTitle,
    description,
    alternates: { canonical: `/live/${room.share_code}` },
    openGraph: {
      title: `${ogTitle} · ${SITE_NAME}`,
      description,
      url,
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
    twitter: {
      card: "summary_large_image",
      title: `${ogTitle} · ${SITE_NAME}`,
      description,
      images: [SITE_OG_IMAGE],
    },
  };
}

export default async function LiveRoomPage({ params }: PageProps) {
  const { key } = await params;
  const [bundle, session] = await Promise.all([getBundle(key), getSession()]);
  if (!bundle) notFound();

  const viewer = {
    memberId: session?.member.id ?? null,
    memberName: session?.member.name ?? "",
    canManage: canManageLiveRoom(session, bundle.room),
  };
  const shareUrl = `${SITE_URL}/live/${bundle.room.share_code}`;

  return (
    <LiveRoomClient
      initialBundle={bundle}
      viewer={viewer}
      shareUrl={shareUrl}
      serverNowMs={liveNowMs()}
    />
  );
}
