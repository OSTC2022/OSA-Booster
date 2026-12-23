import { AppNavTracker } from "@/components/app-nav-tracker";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="crewone-bg flex min-h-screen flex-col">
      <AppNavTracker />
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-5 sm:px-6 lg:px-8">{children}</main>
      <SiteFooter />
    </div>
  );
}
