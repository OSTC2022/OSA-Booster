import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin } from "@/lib/auth";
import { getPlan } from "@/lib/plans";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";

function addOneMonthIso(from: Date): string {
  const next = new Date(from.getTime());
  next.setMonth(next.getMonth() + 1);
  return next.toISOString();
}

/**
 * 크루 월 구독 관리 (1단계 — PG 결제 연동 전이라 상태·플랜만 관리)
 * action: change_plan | start | cancel_schedule | cancel_revoke
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member, crew } = auth.session;
  if (!isCrewAdmin(member)) return jsonError("크루장만 구독을 관리할 수 있습니다.", 403);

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
    patch.plan = planId as CrewRow["plan"];
    eventType = "plan_changed";
    nextPlan = planId;
    note = `${getPlan(planId).name} 플랜(월 ${getPlan(planId).priceKrw.toLocaleString("ko-KR")}원)으로 변경`;
  } else if (action === "start") {
    // PG 결제 연동은 2단계 — 지금은 상태를 구독 중(active)으로 올리고 1개월 이용 기간을 잡는다.
    patch.subscription_status = "active";
    patch.current_period_end = addOneMonthIso(now);
    patch.trial_ends_at = null;
    patch.cancel_at_period_end = false;
    eventType = "activated";
    note = "구독 시작 (PG 결제 연동 전 — 입금 확인 후 활성)";
  } else if (action === "cancel_schedule") {
    if (crew.subscription_status === "canceled") return jsonError("이미 해지된 크루입니다.");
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
