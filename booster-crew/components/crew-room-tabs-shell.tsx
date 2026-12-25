"use client";

import { usePathname, useSearchParams } from "next/navigation";

import { CrewRoomTabs } from "@/components/crew-room-tabs";
import type { SwitchCrewItem } from "@/components/crew-switcher";
import { isRoomTabKey, normalizeRoomTabOrder, type RoomTabKey } from "@/lib/room-tabs";

/**
 * 크루방 탭 공통 레이아웃(`crews/[id]/(tabs)/layout.tsx`)에서 쓰는 클라이언트 셸.
 *  · 탭 줄은 레이아웃에 한 번만 렌더돼 탭을 옮겨 다녀도 다시 마운트되지 않는다(높이·위치·가로 스크롤 그대로).
 *  · 지금 활성 탭은 서버 props 대신 현재 주소(pathname·?tab=)에서 바로 읽는다.
 */
export function CrewRoomTabsShell({
  crewId,
  canManage,
  memberCount,
  tabOrder,
  switchCrews,
  activeCrewId,
  initialTwoRow,
}: {
  crewId: string;
  canManage: boolean;
  memberCount?: number;
  tabOrder?: unknown;
  switchCrews?: SwitchCrewItem[];
  activeCrewId?: string | null;
  initialTwoRow?: boolean;
}) {
  const pathname = usePathname() ?? "";
  const searchParams = useSearchParams();
  const order = normalizeRoomTabOrder(tabOrder);

  let active: RoomTabKey;
  if (pathname.endsWith("/training")) active = "training";
  else if (pathname.endsWith("/marathon")) active = "marathon";
  else if (pathname.endsWith("/calendar")) active = "calendar";
  else if (pathname.endsWith("/votes")) active = "votes";
  else if (pathname.endsWith("/challenge")) active = "challenge";
  else {
    // 크루방(/crews/[id]/room) — ?tab= 이 없으면 운영진이 저장한 순서의 맨 앞 탭
    const tab = searchParams.get("tab");
    active = isRoomTabKey(tab) ? tab : order[0];
  }

  return (
    <CrewRoomTabs
      crewId={crewId}
      active={active}
      canManage={canManage}
      memberCount={memberCount}
      tabOrder={tabOrder}
      switchCrews={switchCrews}
      activeCrewId={activeCrewId}
      initialTwoRow={initialTwoRow}
    />
  );
}
