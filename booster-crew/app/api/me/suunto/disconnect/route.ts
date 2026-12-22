import { jsonOk, requireSession } from "@/lib/api";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 순토 자동 연동 해제 — crew_suunto_connections 행만 지운다.
 *  · 저장된 순토 토큰을 삭제하므로 이후 순토 워크아웃 웹훅은 이 회원과 매칭되지 않는다.
 */
export async function POST() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const db = getDb();
  const { error } = await db
    .from("crew_suunto_connections")
    .delete()
    .eq("member_id", auth.session.member.id);
  if (error) {
    return jsonOk({ disconnected: false, error: error.message });
  }
  return jsonOk({ disconnected: true });
}
