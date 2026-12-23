/**
 * 크루방 탭 본문 로딩 스켈레톤 — 상단 메뉴 탭 줄(레이아웃)은 그대로 고정된 채 이 본문 영역만 잠깐 스켈레톤을 보여 준다.
 */
export default function CrewTabsLoading() {
  return (
    <div className="min-h-[85vh] space-y-5" data-testid="site-loading" aria-busy="true" aria-label="불러오는 중">
      <div className="panel animate-pulse p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-7 w-32 rounded-xl bg-sky-100" />
          <div className="h-6 w-20 rounded-full bg-sky-50" />
          <div className="h-6 w-28 rounded-lg bg-sky-50" />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <div className="h-8 w-20 rounded-xl bg-sky-50" />
          <div className="h-8 w-20 rounded-xl bg-sky-100" />
          <div className="h-8 w-20 rounded-xl bg-sky-50" />
          <div className="h-8 w-20 rounded-xl bg-sky-50" />
        </div>
      </div>
      <div className="panel animate-pulse space-y-3 p-5">
        <div className="h-4 w-40 rounded-full bg-sky-100" />
        <div className="h-10 rounded-xl bg-sky-50" />
        <div className="h-10 rounded-xl bg-sky-50" />
        <div className="h-10 rounded-xl bg-sky-50" />
      </div>
    </div>
  );
}
