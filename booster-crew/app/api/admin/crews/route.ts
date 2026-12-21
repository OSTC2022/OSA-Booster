import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { getDb } from "@/lib/supabase";
import type { CrewRow, CrewSubscriptionStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const STATUSES: CrewSubscriptionStatus[] = ["trialing", "active", "canceled", "past_due"];

/** 크루 구독 상태/플랜 변경 (플랫폼 관리자) */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 크루 구독을 관리할 수 있습니다.", 403);
  }

  const body = await readJsonBody(request);
  const crewId = str(body.crewId);
  if (!crewId) return jsonError("크루를 선택해 주세요.");

  const db = getDb();
  const { data } = await db.from("crews").select("*").eq("id", crewId).maybeSingle();
  const crew = data as CrewRow | null;
  if (!crew) return jsonError("크루를 찾을 수 없습니다.", 404);

  const patch: Partial<CrewRow> = { updated_at: new Date().toISOString() };
  const notes: string[] = [];

  const status = str(body.subscriptionStatus);
  if (status) {
    if (!STATUSES.includes(status as CrewSubscriptionStatus)) {
      return jsonError("구독 상태 값이 올바르지 않습니다.");
    }
    patch.subscription_status = status as CrewSubscriptionStatus;
    notes.push(`상태 → ${status}`);
    if (status === "active") {
      patch.cancel_at_period_end = false;
      if (!crew.current_period_end) {
        const next = new Date();
        next.setMonth(next.getMonth() + 1);
        patch.current_period_end = next.toISOString();
      }
    }
    if (status === "canceled") patch.cancel_at_period_end = false;
  }

  const plan = str(body.plan);
  if (plan) {
    if (!["basic", "standard", "pro"].includes(plan)) return jsonError("요금제가 올바르지 않습니다.");
    patch.plan = plan as CrewRow["plan"];
    notes.push(`플랜 → ${plan}`);
  }

  if (Object.keys(patch).length <= 1) return jsonError("변경할 내용이 없습니다.");

  const { error } = await db.from("crews").update(patch).eq("id", crewId);
  if (error) return jsonError(error.message, 500);

  await db.from("crew_subscription_events").insert({
    crew_id: crewId,
    event_type: patch.subscription_status === "canceled" ? "canceled" : "status_changed",
    plan: patch.plan ?? crew.plan,
    note: `플랫폼 관리자: ${notes.join(", ")}`,
  });

  return jsonOk();
}
