import { AdminQuickAccessProvider } from "@/components/admin-quick-access";
import { AppNavTracker } from "@/components/app-nav-tracker";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { VersionUpdater } from "@/components/version-updater";
import { getSession, isPlatformAdmin } from "@/lib/auth";

export default async function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // 플랫폼 관리자에게만 관리자 빠른 메뉴(좌상단 가입 대기 · 회원 조회/수정) 상태를 연다.
  //  · getSession 은 React cache() 로 감싸져 있어 SiteHeader 와 같은 요청 안에서 중복 조회하지 않는다.
  //  · 일반 회원·비로그인은 enabled=false — 위젯 미노출 + 요약 API 호출 0
  const session = await getSession();
  const adminQuickAccess = isPlatformAdmin(session?.member);

  return (
    <AdminQuickAccessProvider enabled={adminQuickAccess}>
      <div className="crewone-bg flex min-h-screen flex-col">
        <AppNavTracker />
        <VersionUpdater />
        <SiteHeader />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-7 sm:px-6 sm:pb-8 lg:px-8">{children}</main>
        <SiteFooter />
      </div>
    </AdminQuickAccessProvider>
  );
}
