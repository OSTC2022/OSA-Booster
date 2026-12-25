import { jsonError, jsonOk, requireSession } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { loadQuickPending } from "@/lib/admin-quick-access-server";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 가입 대기 탭 — 승인 대기 회원/추가 크루 신청 + 개설 승인 대기 크루 (플랫폼 관리자 전용) */
export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 볼 수 있습니다.", 403);
  }
  try {
    const payload = await loadQuickPending(getDb());
    return jsonOk({ ...payload });
  } catch (error) {
    console.error("[admin/quick-access/pending] GET", error instanceof Error ? error.message : error);
    return jsonError("가입 대기 목록을 불러오지 못했습니다.", 500);
  }
}
