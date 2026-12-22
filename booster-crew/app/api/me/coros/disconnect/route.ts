import { jsonOk, requireSession } from "@/lib/api";
import { deauthorizeCorosToken, getCorosConfig } from "@/lib/coros";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 코로스 자동 연동 해제 — crew_coros_connections 행을 지운다.
 *  · 저장된 토큰을 삭제하므로 이후 코로스 워크아웃 웹훅은 이 회원과 매칭되지 않는다.
 *  · COROS_CLIENT_ID/SECRET 이 설정돼 있으면 COROS deauthorize(§3.4)도 best-effort 로 호출해
 *    토큰을 COROS 쪽에서도 무효화한다(실패해도 로컬 삭제는 그대로 진행).
 */
export async function POST() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const db = getDb();
  const memberId = auth.session.member.id;

  const { data: conn } = await db
    .from("crew_coros_connections")
    .select("access_token")
    .eq("member_id", memberId)
    .maybeSingle();
  const accessToken = (conn as { access_token?: string } | null)?.access_token ?? "";
  if (accessToken && getCorosConfig().configured) {
    await deauthorizeCorosToken(accessToken).catch(() => false);
  }

  const { error } = await db.from("crew_coros_connections").delete().eq("member_id", memberId);
  if (error) {
    return jsonOk({ disconnected: false, error: error.message });
  }
  return jsonOk({ disconnected: true });
}
