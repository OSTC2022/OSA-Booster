import { jsonOk, requireSession } from "@/lib/api";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 크루대항전 가민 연동 해제 — crew_garmin_connections 행만 지운다.
 * 가민 사용자 등록 해제는 하지 않는다: 같은 가민 계정이 원스텝(onesteptc.com)에도
 * 연결돼 있을 수 있어서, 가민 쪽 등록을 풀면 원스텝 자동 업로드까지 끊기기 때문이다.
 */
export async function POST() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const db = getDb();
  const { error } = await db
    .from("crew_garmin_connections")
    .delete()
    .eq("member_id", auth.session.member.id);
  if (error) {
    return jsonOk({ disconnected: false, error: error.message });
  }
  return jsonOk({ disconnected: true });
}
