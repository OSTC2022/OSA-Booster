"use client";

import Link from "next/link";

import { H_CHIP_CLASS, HChipStrip, type HChipItem } from "@/components/h-scroll-chips";

export type CrewRoomTab = "board" | "training" | "marathon" | "challenge" | "members";

/** 크루방 상단 탭 — 게시판 · 주간 훈련표 · 대회 일정 · 챌린지 · 멤버 (한 줄 가로 슬라이드) */
export function CrewRoomTabs({
  crewId,
  active,
  canManage = false,
  memberCount,
}: {
  crewId: string;
  active: CrewRoomTab;
  canManage?: boolean;
  memberCount?: number;
}) {
  const base = `/crews/${crewId}`;
  const tabs: { id: CrewRoomTab; href: string; label: string }[] = [
    { id: "board", href: `${base}/room`, label: "💬 게시판" },
    { id: "training", href: `${base}/training`, label: "🏃 주간 훈련표" },
    { id: "marathon", href: `${base}/marathon`, label: "🏆 대회 일정" },
    { id: "challenge", href: `${base}/challenge`, label: "🔥 챌린지" },
    {
      id: "members",
      href: `${base}/room?tab=members`,
      label: memberCount !== undefined ? `👥 멤버 (${memberCount}명)` : "👥 멤버",
    },
  ];
  const items: HChipItem[] = tabs.map((tab) => ({
    key: tab.id,
    href: tab.href,
    label: tab.label,
    active: tab.id === active,
    testId: `crew-tab-${tab.id}`,
  }));

  return (
    <HChipStrip
      items={items}
      ariaLabel="크루방 메뉴"
      testId="crew-room-tabs"
      trailing={
        canManage ? (
          <Link
            href="/crew"
            prefetch
            data-testid="crew-tab-manage"
            className={`${H_CHIP_CLASS} border-sky-100 bg-white !px-3 !text-[12px] text-slate-500 hover:border-sky-300 hover:bg-sky-50 hover:text-blue-700`}
          >
            ⚙️ 크루 관리
          </Link>
        ) : null
      }
    />
  );
}
