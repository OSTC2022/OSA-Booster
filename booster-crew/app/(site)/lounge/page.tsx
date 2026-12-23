import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CrewDirectory } from "@/components/crew-directory";
import { LoungeBoard } from "@/components/lounge-board";
import { SharedMarathonBoard } from "@/components/shared-marathon-board";
import { approvedMemberships, getSession, isPendingCrewMember, isPlatformAdmin } from "@/lib/auth";
import { getDb } from "@/lib/supabase";
import { SITE_NAME } from "@/lib/site-brand";
import { getCrewDirectory } from "@/lib/crew-directory";
import { LOUNGE_CATEGORIES, isLoungeCategory } from "@/lib/lounge";
import { getLoungeBoardPosts } from "@/lib/lounge-data";
import { loadSharedMarathonBundle } from "@/lib/shared-marathon-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: `${SITE_NAME} 광장`,
  description: `${SITE_NAME} 광장 — 전국 러닝 크루 탐색, 대회 일정, 크루원들의 러닝 소식을 한곳에서 만나 보세요.`,
  alternates: { canonical: "/lounge" },
};

type LoungeTab = "crews" | "marathon" | "feed";

export default async function LoungePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string; tab?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const tab: LoungeTab = sp.tab === "marathon" ? "marathon" : sp.tab === "feed" ? "feed" : "crews";
  const category = isLoungeCategory(sp.category) ? sp.category : null;
  const q = (sp.q ?? "").trim();
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const session = await getSession();
  if (isPendingCrewMember(session)) redirect("/home");
  if (!session && tab !== "crews") {
    redirect(`/login?tab=login&next=${encodeURIComponent(`/lounge?tab=${tab}`)}`);
  }

  const [directory, board, marathonBundle] = await Promise.all([
    tab === "crews" ? getCrewDirectory() : Promise.resolve(null),
    tab === "feed" ? getLoungeBoardPosts({ category, q, page, viewerId: session?.member.id ?? null }) : Promise.resolve(null),
    tab === "marathon" ? loadSharedMarathonBundle(session?.member ?? null, null) : Promise.resolve(null),
  ]);
  const tabItems: { id: LoungeTab; href: string; label: string; testId: string }[] = [
    { id: "crews", href: "/lounge?tab=crews", label: "🏟️ 크루 탐색", testId: "lounge-tab-crews" },
    { id: "marathon", href: "/lounge?tab=marathon", label: "🏆 대회 일정", testId: "lounge-tab-marathon" },
    { id: "feed", href: "/lounge?tab=feed", label: "💬 소통 피드", testId: "lounge-tab-feed" },
  ];

  // 광장 크루 상세 모달 ⚙ 크루 설정 — 해당 크루의 크루장·운영진(또는 플랫폼 총관리자)에게만 노출된다.
  // 관리할 수 있는 크루 id → 초대 코드(로그인한 본인에게만 서버 렌더로 전달 — 페이지 소스에도 관리 크루만 포함)
  const platformAdmin = Boolean(session && isPlatformAdmin(session.member));
  const manageableCrews: Record<string, { inviteCode: string }> = {};
  if (session) {
    if (platformAdmin) {
      const { data: crewRows } = await getDb().from("crews").select("id, invite_code");
      for (const row of (crewRows ?? []) as { id: string; invite_code: string }[]) {
        manageableCrews[row.id] = { inviteCode: row.invite_code };
      }
    } else {
      for (const ms of approvedMemberships(session)) {
        if (ms.role === "owner" || ms.role === "manager") {
          manageableCrews[ms.crewId] = { inviteCode: ms.crew.invite_code };
        }
      }
    }
  }

  return (
    <div className="space-y-5">
      <section className="panel relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-blue-50 blur-3xl" />
        <div className="relative">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              🏟️ 크루원 광장
            </h1>
            <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-slate-500">
              지역별 인기 크루를 둘러보고, 전국 공용 마라톤 대회 일정에서 종목을 골라 참여 신청하며, 네이버
              카페형 소통 피드에서 러닝 소식을 나누는 커뮤니티 광장입니다.
            </p>
          </div>
        </div>

        {/* 서브 탭 — 크루 탐색 → 대회 일정 → 소통 피드 (순서 고정) */}
        <div
          className="relative mt-4 grid w-full max-w-md grid-cols-3 gap-1 rounded-2xl bg-sky-100/70 p-1"
          role="tablist"
          aria-label="광장 메뉴"
        >
          {tabItems.map((item) => {
            const active = tab === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                role="tab"
                aria-selected={active}
                data-testid={item.testId}
                className={`flex items-center justify-center whitespace-nowrap rounded-xl px-1.5 py-2.5 text-center text-[11.5px] font-extrabold transition-colors sm:px-4 sm:text-[13px] ${
                  active ? "bg-blue-600 text-white shadow-sm" : "text-slate-700 hover:bg-sky-50"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </section>

      {tab === "crews" && directory ? (
        <CrewDirectory
          data={directory}
          viewer={{
            loggedIn: Boolean(session),
            myCrewId: session?.crew?.id ?? null,
            memberStatus: session?.member.join_status ?? "approved",
            isPlatformAdmin: platformAdmin,
            manageableCrews,
          }}
        />
      ) : null}

      {tab === "marathon" && marathonBundle ? (
        <SharedMarathonBoard initialBundle={marathonBundle} />
      ) : null}

      {tab === "feed" ? (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="게시판 말머리">
              {LOUNGE_CATEGORIES.map((c) => {
                const active = category === c.id;
                // 선택된 말머리 칩을 한 번 더 누르면 토글 해제되어 전체 글 목록으로 돌아간다
                const chipParams = new URLSearchParams({ tab: "feed" });
                if (!active) chipParams.set("category", c.id);
                if (q) chipParams.set("q", q);
                return (
                  <Link
                    key={c.id}
                    href={`/lounge?${chipParams.toString()}`}
                    aria-current={active ? "page" : undefined}
                    aria-pressed={active}
                    data-testid={`lounge-cat-${c.id}`}
                    className={`rounded-xl border px-3.5 py-2 text-[12px] font-bold ${
                      active
                        ? c.id === "notice"
                          ? "border-red-400 bg-red-50 text-red-600"
                          : "border-blue-500 bg-blue-50 text-blue-700"
                        : c.id === "notice"
                          ? "border-red-100 bg-red-50/50 text-red-600 hover:border-red-300"
                          : "border-sky-100 bg-sky-50 text-slate-700 hover:border-sky-300"
                    }`}
                  >
                    {c.icon} {c.label}
                  </Link>
                );
              })}
            </div>

            <form action="/lounge" method="get" className="flex items-center gap-1.5">
              <input type="hidden" name="tab" value="feed" />
              {category && <input type="hidden" name="category" value={category} />}
              <input
                name="q"
                defaultValue={q}
                data-testid="lounge-search-input"
                className="field min-w-0 flex-1"
                placeholder="제목·내용·작성자·크루명으로 검색"
                aria-label="광장 검색"
              />
              <button
                type="submit"
                data-testid="lounge-search-btn"
                className="btn-ghost shrink-0 !px-3 whitespace-nowrap"
              >
                검색
              </button>
              {session ? (
                <Link
                  href={`/lounge/new${category ? `?category=${category}` : ""}`}
                  data-testid="lounge-write-button"
                  className="btn-primary shrink-0 !px-3 !py-2 !text-[12.5px] whitespace-nowrap"
                >
                  ✏️ 글쓰기
                </Link>
              ) : null}
            </form>
          </section>

          {board ? (
            <LoungeBoard
              key={`${category ?? "all"}-${q}-${board.page}`}
              initialData={board}
              category={category}
              q={q}
              viewer={{
                memberId: session?.member.id ?? null,
                isPlatformAdmin: Boolean(session && isPlatformAdmin(session.member)),
              }}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
