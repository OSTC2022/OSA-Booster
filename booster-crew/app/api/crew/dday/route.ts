import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin, isPlatformAdmin, resolveManagedCrew } from "@/lib/auth";
import { parseCrewDdaySetting, type CrewDdaySetting } from "@/lib/crew-events";
import { loadCrewDdayContext, withDdaySetting } from "@/lib/crew-events-server";
import { invalidateTtlCache } from "@/lib/server-cache";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 크루 카드 D-Day 배지 설정 (크루장·운영진·플랫폼 관리자)
 *  · POST /api/crew/dday
 *      { crewId, enabled, sourceType: 'auto' | 'event' | 'race', eventId?, raceId? }
 *  · crews.card_customization.ddaySetting 에 저장하고 crew_events.is_pinned_dday 를 맞춰 준다
 *      - event 지정: 그 일정만 고정(is_pinned_dday=true)
 *      - auto/race  : 고정 일정 해제
 *  · 과거 날짜 자동 숨김은 resolveCrewDday 가 처리 · enabled=false 면 배지 숨김
 */

function revalidateCrewCards(crewId: string) {
  revalidatePath("/", "layout");
  revalidatePath("/home");
  revalidatePath("/crew");
  revalidatePath("/lounge");
  revalidatePath("/hall");
  revalidatePath(`/crews/${crewId}`);
  revalidatePath(`/crews/${crewId}/room`);
  revalidatePath(`/crews/${crewId}/calendar`);
  invalidateTtlCache("crew-directory");
}

export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const crewId = str(body.crewId);

  const managed = await resolveManagedCrew(auth.session, crewId);
  if (!managed) return jsonError("소속 크루가 없습니다.", 403);
  const { member, crew } = managed;
  if (!(isCrewAdmin(member) || isPlatformAdmin(member))) {
    return jsonError("크루장·운영진만 크루 카드 D-Day를 설정할 수 있습니다.", 403);
  }

  const db = getDb();
  const enabled = body.enabled !== false;
  const rawSource = str(body.sourceType);
  let sourceType: CrewDdaySetting["sourceType"] =
    rawSource === "event" || rawSource === "race" ? rawSource : "auto";

  let eventId: string | undefined;
  let raceId: string | undefined;
  let label: string | undefined;
  let targetDate: string | undefined;

  if (sourceType === "event") {
    eventId = str(body.eventId);
    if (!eventId) return jsonError("D-Day로 고정할 크루 일정을 선택해 주세요.", 400);
    const { data: row, error } = await db
      .from("crew_events")
      .select("id, title, event_date")
      .eq("id", eventId)
      .eq("crew_id", crew.id)
      .maybeSingle();
    if (error) {
      console.error("[crew/dday] event lookup", error.message);
      return jsonError("일정을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
    }
    if (!row) {
      sourceType = "auto";
      eventId = undefined;
    } else {
      const ev = row as { id: string; title: string; event_date: string };
      label = ev.title;
      targetDate = String(ev.event_date ?? "").slice(0, 10);
    }
  } else if (sourceType === "race") {
    raceId = str(body.raceId);
    if (!raceId) return jsonError("D-Day로 고정할 대회를 선택해 주세요.", 400);
    const [{ data: sharedRow, error: sharedErr }, { data: crewRaceRow, error: crewRaceErr }] = await Promise.all([
      db
        .from("crew_shared_marathons")
        .select("id, title, event_date, is_hidden")
        .eq("id", raceId)
        .eq("is_hidden", false)
        .maybeSingle(),
      db
        .from("crew_marathon_events")
        .select("id, title, event_date, is_hidden")
        .eq("id", raceId)
        .eq("crew_id", crew.id)
        .eq("is_hidden", false)
        .maybeSingle(),
    ]);
    if (sharedErr) console.error("[crew/dday] shared race lookup", sharedErr.message);
    if (crewRaceErr) console.error("[crew/dday] crew race lookup", crewRaceErr.message);
    const raceRow = (sharedRow ?? crewRaceRow) as { id: string; title: string; event_date: string } | null;
    if (!raceRow) {
      sourceType = "auto";
      raceId = undefined;
    } else {
      label = (raceRow.title ?? "").trim();
      targetDate = String(raceRow.event_date ?? "").slice(0, 10);
    }
  }

  const rawSetting: Record<string, unknown> = { enabled, sourceType };
  if (eventId) rawSetting.eventId = eventId;
  if (raceId) rawSetting.raceId = raceId;
  if (label) rawSetting.label = label;
  if (targetDate) rawSetting.targetDate = targetDate;
  const setting = parseCrewDdaySetting(rawSetting);

  const nowIso = new Date().toISOString();
  const nextCustomization = withDdaySetting(crew.card_customization, setting);
  const { error: customErr } = await db
    .from("crews")
    .update({ card_customization: nextCustomization, updated_at: nowIso })
    .eq("id", crew.id);
  if (customErr) {
    console.error("[crew/dday] card_customization update", customErr.message);
    return jsonError("D-Day 설정을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }

  // crew_events.is_pinned_dday 동기화 — event 지정일 때만 그 일정 고정(크루당 1개)
  if (setting.sourceType === "event" && setting.eventId) {
    await db
      .from("crew_events")
      .update({ is_pinned_dday: false, updated_at: nowIso })
      .eq("crew_id", crew.id)
      .eq("is_pinned_dday", true)
      .neq("id", setting.eventId);
    const { error: pinErr } = await db
      .from("crew_events")
      .update({ is_pinned_dday: true, updated_at: nowIso })
      .eq("id", setting.eventId)
      .eq("crew_id", crew.id);
    if (pinErr) console.error("[crew/dday] pin event", pinErr.message);
  } else {
    const { error: unpinErr } = await db
      .from("crew_events")
      .update({ is_pinned_dday: false, updated_at: nowIso })
      .eq("crew_id", crew.id)
      .eq("is_pinned_dday", true);
    if (unpinErr) console.error("[crew/dday] unpin events", unpinErr.message);
  }

  const ctx = await loadCrewDdayContext({ id: crew.id, card_customization: nextCustomization });
  revalidateCrewCards(crew.id);

  return jsonOk({ ddaySetting: setting, dday: ctx.dday });
}
