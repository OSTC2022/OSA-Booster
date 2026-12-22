import { NextResponse, type NextRequest } from "next/server";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { getSession, setActiveCrewCookie, sessionMemberForCrew } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * 보고 있는(활성) 크루 전환 — 소속 크루(최대 2개) 사이를 자유롭게 오간다.
 *  · crew_active_crew 쿠키로 기억하며, 그 크루의 승인 소속일 때만 전환할 수 있다.
 *  · 주 크루(crew_members.crew_id)·대항전 대표 크루는 바뀌지 않는다.
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const crewId = str(body.crewId);
  if (!crewId) return jsonError("전환할 크루를 선택해 주세요.");
  const scoped = sessionMemberForCrew(auth.session, crewId);
  if (!scoped || (scoped.membership.joinStatus ?? "approved") !== "approved") {
    return jsonError("가입한 크루만 전환할 수 있어요.", 403);
  }
  const response = jsonOk({
    crewId,
    crewName: scoped.membership.crew.name,
    redirect: `/crews/${crewId}/room`,
  });
  setActiveCrewCookie(response, crewId);
  return response;
}

/**
 * GET — 링크 이동용 (크루방의 ⚙️ 크루 관리 등).
 *  /api/crew/switch?crewId=<id>&next=/crew → 활성 크루를 바꾸고 next 로 리다이렉트.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const crewId = url.searchParams.get("crewId")?.trim() ?? "";
  const rawNext = url.searchParams.get("next") ?? "";
  const safeNext = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : `/crews/${crewId}/room`;
  const session = await getSession();
  if (!session) {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(safeNext)}`, url.origin));
  }
  const response = NextResponse.redirect(new URL(safeNext, url.origin));
  const scoped = crewId ? sessionMemberForCrew(session, crewId) : null;
  if (scoped && (scoped.membership.joinStatus ?? "approved") === "approved") {
    setActiveCrewCookie(response, crewId);
  }
  return response;
}
