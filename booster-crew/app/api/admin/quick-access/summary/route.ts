import { jsonError, jsonOk, requireSession } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { buildQuickSummary } from "@/lib/admin-quick-access";
import { loadQuickSummary, loadQuickTotalMembers } from "@/lib/admin-quick-access-server";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 관리자 빠른 메뉴 좌상단 배지 — 승인 대기 회원·추가 크루 신청·개설 승인 대기 크루 수 + 총회원 수 (플랫폼 관리자 전용) */
export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 볼 수 있습니다.", 403);
  }
  try {
    const db = getDb();
    const [summary, totalMembers] = await Promise.all([loadQuickSummary(db), loadQuickTotalMembers(db)]);
    return jsonOk({ summary, totalMembers });
  } catch (error) {
    console.error("[admin/quick-access/summary] GET", error instanceof Error ? error.message : error);
    return jsonOk({ summary: buildQuickSummary(0, 0, 0), totalMembers: 0 });
  }
}
