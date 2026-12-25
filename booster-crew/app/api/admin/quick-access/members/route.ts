import { jsonError, jsonOk, requireSession } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { normalizeQuickSearchQuery } from "@/lib/admin-quick-access";
import { searchQuickMembers } from "@/lib/admin-quick-access-server";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 회원 조회·수정 탭 검색 — 이름·아이디·이메일·전화번호·크루명 (빈 검색어면 최근 가입 회원) */
export async function GET(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 볼 수 있습니다.", 403);
  }
  try {
    const url = new URL(request.url);
    const query = normalizeQuickSearchQuery(url.searchParams.get("q") ?? "");
    const members = await searchQuickMembers(getDb(), query);
    return jsonOk({ query, members, count: members.length });
  } catch (error) {
    console.error("[admin/quick-access/members] GET", error instanceof Error ? error.message : error);
    return jsonError("회원 검색에 실패했습니다.", 500);
  }
}
