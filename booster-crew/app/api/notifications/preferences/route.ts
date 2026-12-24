import { jsonError, jsonOk, readJsonBody, requireSession } from "@/lib/api";
import {
  NOTIFICATION_CATEGORIES,
  mergeNotificationPrefs,
  normalizeNotificationPrefs,
} from "@/lib/notification-shared";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 알림 종류별 ON/OFF 조회 — 로그인 회원 본인 것만 */
export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const db = getDb();
  const { data, error } = await db
    .from("crew_members")
    .select("notification_prefs")
    .eq("id", auth.session.member.id)
    .maybeSingle();
  if (error) return jsonError("알림 설정을 불러오지 못했습니다.", 500);
  const preferences = normalizeNotificationPrefs((data as { notification_prefs?: unknown } | null)?.notification_prefs);
  return jsonOk({
    preferences,
    categories: NOTIFICATION_CATEGORIES.map((c) => ({ ...c })),
  });
}

/**
 * 알림 종류별 ON/OFF 저장 — 본문 { preferences: { notice:false, ... } } 또는 평면 { notice:false, ... }
 *  · 알 수 없는 키·불리언이 아닌 값은 무시하고 기존 설정에 병합한다.
 */
export async function PATCH(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const patch = body.preferences && typeof body.preferences === "object" ? body.preferences : body;

  const db = getDb();
  const memberId = auth.session.member.id;
  const { data, error } = await db
    .from("crew_members")
    .select("notification_prefs")
    .eq("id", memberId)
    .maybeSingle();
  if (error) return jsonError("알림 설정을 불러오지 못했습니다.", 500);

  const current = (data as { notification_prefs?: unknown } | null)?.notification_prefs;
  const merged = mergeNotificationPrefs(current, patch);
  const { error: updateError } = await db
    .from("crew_members")
    .update({ notification_prefs: merged })
    .eq("id", memberId);
  if (updateError) return jsonError("알림 설정을 저장하지 못했습니다.", 500);
  return jsonOk({ preferences: merged });
}
