import Link from "next/link";

export type CrewRoomTab = "board" | "training" | "marathon" | "challenge" | "members";

/** 크루방 상단 탭 — 게시판 · 주간 훈련표 · 대회 일정 · 챌린지 · 멤버 (크루 내부 전용) */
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

  return (
    <nav aria-label="크루방 메뉴" className="flex flex-wrap items-center gap-2">
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={isActive ? "page" : undefined}
            data-testid={`crew-tab-${tab.id}`}
            className={`rounded-xl border px-3.5 py-2 text-[12.5px] font-bold transition-colors ${
              isActive
                ? "border-blue-500 bg-blue-50 text-blue-700"
                : "border-sky-100 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
      {canManage ? (
        <Link
          href="/crew"
          className="ml-auto rounded-xl border border-sky-100 bg-white px-3.5 py-2 text-[12px] font-bold text-slate-500 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-blue-700"
        >
          ⚙️ 크루 관리
        </Link>
      ) : null}
    </nav>
  );
}
