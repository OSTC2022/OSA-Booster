import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin } from "@/lib/auth";
import { getPlan, isPlanAvailable } from "@/lib/plans";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";

function addOneMonthIso(from: Date): string {
  const next = new Date(from.getTime());
  next.setMonth(next.getMonth() + 1);
  return next.toISOString();
}

/**
 * 크루 요금제 관리 (크루장)
 *  · 지금은 베이직(무료)만 제공 — 다른 플랜 변경은 "오픈 예정" 안내로 거절한다. (금액은 노출하지 않음)
 * action: change_plan | start | cancel_schedule | cancel_revoke
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member, crew } = auth.session;
  if (!crew) return jsonError("소속 크루가 없습니다.", 403);
  if (!isCrewAdmin(member)) return jsonError("크루장만 요금제를 관리할 수 있습니다.", 403);

  const body = await readJsonBody(request);
  const action = str(body.action);
  const db = getDb();
  const now = new Date();
  const nowIso = now.toISOString();

  const patch: Partial<CrewRow> = { updated_at: nowIso };
  let eventType = "status_changed";
  let note = "";
  let nextPlan: string | null = null;

  if (action === "change_plan") {
    const planId = str(body.plan);
    if (!["basic", "standard", "pro"].includes(planId)) return jsonError("요금제를 선택해 주세요.");
    if (!isPlanAvailable(planId)) return jsonError("아직 오픈 예정인 요금제입니다.", 409);
    patch.plan = planId as CrewRow["plan"];
    eventType = "plan_changed";
    nextPlan = planId;
    note = `${getPlan(planId).name} 플랜으로 변경`;
  } else if (action === "start") {
    patch.subscription_status = "active";
    patch.current_period_end = addOneMonthIso(now);
    patch.trial_ends_at = null;
    patch.cancel_at_period_end = false;
    eventType = "activated";
    note = "무료 베이직 이용 시작";
  } else if (action === "cancel_schedule") {
    if (crew.subscription_status === "canceled") return jsonError("이미 종료된 크루입니다.");
    patch.cancel_at_period_end = true;
    eventType = "cancel_schedule";
    note = "기간 만료 후 해지 예약";
  } else if (action === "cancel_revoke") {
    patch.cancel_at_period_end = false;
    eventType = "cancel_revoked";
    note = "해지 예약 철회";
  } else {
    return jsonError("알 수 없는 요청입니다.");
  }

  const { error } = await db.from("crews").update(patch).eq("id", crew.id);
  if (error) return jsonError(error.message, 500);

  await db.from("crew_subscription_events").insert({
    crew_id: crew.id,
    event_type: eventType,
    plan: nextPlan ?? crew.plan,
    note,
  });

  return jsonOk();
}
