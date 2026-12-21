/** 페이지 전환 시 즉시 보여 주는 스켈레톤 — 서버 응답을 기다리는 동안 체감 속도를 높인다 */
export default function SiteLoading() {
  return (
    <div className="space-y-5" data-testid="site-loading" aria-busy="true" aria-label="불러오는 중">
      <div className="panel animate-pulse p-5 sm:p-6">
        <div className="h-3 w-24 rounded-full bg-sky-100" />
        <div className="mt-3 h-7 w-2/3 max-w-sm rounded-xl bg-sky-100" />
        <div className="mt-3 h-3 w-full max-w-xl rounded-full bg-sky-50" />
        <div className="mt-2 h-3 w-4/5 max-w-md rounded-full bg-sky-50" />
      </div>
      <div className="grid animate-pulse gap-4 lg:grid-cols-2">
        <div className="panel h-56 p-5">
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 rounded-full bg-sky-100" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/2 rounded-full bg-sky-100" />
              <div className="h-3 w-1/3 rounded-full bg-sky-50" />
            </div>
          </div>
          <div className="mt-4 h-24 rounded-2xl bg-sky-50" />
          <div className="mt-3 h-16 rounded-2xl bg-sky-50" />
        </div>
        <div className="panel h-56 p-5">
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 rounded-full bg-sky-100" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/2 rounded-full bg-sky-100" />
              <div className="h-3 w-1/3 rounded-full bg-sky-50" />
            </div>
          </div>
          <div className="mt-4 h-24 rounded-2xl bg-sky-50" />
          <div className="mt-3 h-16 rounded-2xl bg-sky-50" />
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
