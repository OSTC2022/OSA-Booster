import { AppNavTracker } from "@/components/app-nav-tracker";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { VersionUpdater } from "@/components/version-updater";

/**
 * CrewOne 트레이닝 랩(/pace) 전용 레이아웃 — (site) 레이아웃과 같은 헤더·푸터를 쓰되,
 * (site)/loading.tsx 스트리밍 경계 밖에 두어 비로그인 redirect() 가 실제 HTTP 307 로 나가게 한다.
 */
export default function VdotLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="crewone-bg flex min-h-screen flex-col">
      <AppNavTracker />
      <VersionUpdater />
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-7 sm:px-6 sm:pb-8 lg:px-8">{children}</main>
      <SiteFooter />
    </div>
  );
}
