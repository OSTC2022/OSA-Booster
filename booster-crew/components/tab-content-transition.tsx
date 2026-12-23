"use client";

import { usePathname, useSearchParams } from "next/navigation";

/**
 * 크루방 탭 본문 전환 래퍼 — 탭(경로 또는 ?tab=)이 바뀔 때 본문만 짧게 떠오르며 바뀐다.
 *  · 상단 탭 줄은 레이아웃에 있어 그대로 고정되고, 이 안의 본문만 새로 마운트되며 `.room-tab-content` 애니메이션이 재생된다.
 *  · 같은 탭 안의 필터(?category=·?month=·?att= 등) 변경 때는 key 가 그대로라 다시 애니메이션하지 않는다.
 *  · prefers-reduced-motion 사용자에게는 globals.css 규칙이 애니메이션을 사실상 끈다.
 */
export function TabContentTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") ?? "";
  const transitionKey = `${pathname}|${tab}`;
  return (
    <div key={transitionKey} className="room-tab-content">
      {children}
    </div>
  );
}
