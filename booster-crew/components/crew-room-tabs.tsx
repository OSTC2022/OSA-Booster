"use client";

import Link from "next/link";

import { H_CHIP_CLASS, HChipStrip, type HChipItem } from "@/components/h-scroll-chips";
import {
  normalizeRoomTabOrder,
  roomTabHref,
  roomTabLabel,
  type RoomTabKey,
} from "@/lib/room-tabs";

export type CrewRoomTab = RoomTabKey;

/** 크루방 상단 탭 — crews.room_tab_order 순서대로 한 줄 가로 슬라이드, 크루 관리는 우측 끝 고정 */
export function CrewRoomTabs({
  crewId,
  active,
  canManage = false,
  memberCount,
  tabOrder,
}: {
  crewId: string;
  active: CrewRoomTab;
  canManage?: boolean;
  memberCount?: number;
  tabOrder?: unknown;
}) {
  const order = normalizeRoomTabOrder(tabOrder);
  const items: HChipItem[] = order.map((key) => ({
    key,
    href: roomTabHref(crewId, key),
    label: roomTabLabel(key, key === "members" ? memberCount : undefined),
    active: key === active,
    testId: `crew-tab-${key}`,
  }));

  return (
    <HChipStrip
      items={items}
      ariaLabel="크루방 메뉴"
      testId="crew-room-tabs"
      trailing={
        canManage ? (
          <>
            <Link
              href="/crew#room-tab-order"
              data-testid="crew-tab-order-link"
              className={`${H_CHIP_CLASS} border-sky-200 bg-sky-50 !px-3 !text-[12px] text-blue-700 hover:border-blue-300 hover:bg-sky-100`}
            >
              ⇄ 탭 순서
            </Link>
            <Link
              href="/crew"
              prefetch
              data-testid="crew-tab-manage"
              className={`${H_CHIP_CLASS} border-sky-100 bg-white !px-3 !text-[12px] text-slate-500 hover:border-sky-300 hover:bg-sky-50 hover:text-blue-700`}
            >
              ⚙️ 크루 관리
            </Link>
          </>
        ) : null
      }
    />
  );
}
