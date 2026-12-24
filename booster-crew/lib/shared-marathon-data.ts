import { isCrewManager } from "@/lib/crew-training-data";
import {
  compareSharedMarathonEvents,
  formatSharedMarathonDateLabel,
  formatSharedMarathonDayLabel,
  normalizeSharedDistances,
  resolveSharedDistanceOptions,
  resolveSharedMarathonHref,
  sharedMarathonStatusLabel,
  sharedMarathonWeekdayLabel,
  type SharedMarathonBundle,
  type SharedMarathonEventView,
  type SharedMarathonSignupView,
  type SharedMarathonStatus,
} from "@/lib/shared-marathon";
import { getDb } from "@/lib/supabase";
import { todayKstDateKey } from "@/lib/kst";
import type { CrewMemberRow, CrewRow, CrewSharedMarathonRow, CrewSharedMarathonSignupRow } from "@/lib/types";

export type SharedMarathonResult<T = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

type SignupJoinRow = CrewSharedMarathonSignupRow & {
  member: { name: string; crew_id: string | null } | { name: string; crew_id: string | null }[] | null;
};

function memberOf(raw: SignupJoinRow["member"]): { name: string; crew_id: string | null } | null {
  if (!raw) return null;
  return Array.isArray(raw) ? (raw[0] ?? null) : raw;
}

async function fetchCrewLookup(): Promise<Map<string, { name: string; color: string }>> {
  const db = getDb();
  const { data } = await db.from("crews").select("id, name, color");
  return new Map(((data as { id: string; name: string; color: string }[]) ?? []).map((c) => [c.id, c]));
}

async function fetchEventSignups(
  eventId: string,
  crewLookup: Map<string, { name: string; color: string }>,
): Promise<SharedMarathonSignupView[]> {
  const db = getDb();
  const { data, error } = await db
    .from("crew_shared_marathon_signups")
    .select("id, event_id, member_id, distances, created_at, updated_at, member:crew_members(name, crew_id)")
    .eq("event_id", eventId)
    .order("created_at", { ascending: true });
  if (error) {
    console.error("[shared-marathon] fetchEventSignups", error.message);
    return [];
  }
  return ((data ?? []) as SignupJoinRow[]).map((row) => {
    const member = memberOf(row.member);
    const crew = member?.crew_id ? crewLookup.get(member.crew_id) ?? null : null;
    return {
      member_id: row.member_id,
      member_name: member?.name ?? "크루원",
      crew_id: member?.crew_id ?? null,
      crew_name: crew?.name ?? null,
      crew_color: crew?.color ?? null,
      signed_at: row.created_at,
      distances: normalizeSharedDistances(row.distances),
    };
  });
}

function normalizeStatus(value: string | null | undefined): SharedMarathonStatus {
  if (value === "open" || value === "closed" || value === "cancelled" || value === "unknown") return value;
  return "unknown";
}

/**
 * 전역 공용 마라톤 대회 일정 불러오기
 * · mode = "crew" : 크루 내부 대회 일정 탭 (크루 고정 대회 우선 정렬 + 크루장·운영진 고정 가능)
 * · mode = "lounge" : 광장 대회 일정 탭 (모든 회원·비회원 조회 가능)
 */
export async function loadSharedMarathonBundle(
  viewer: CrewMemberRow | null,
  crew: CrewRow | null,
): Promise<SharedMarathonBundle> {
  const db = getDb();
  const todayKey = todayKstDateKey();
  const mode: "crew" | "lounge" = crew ? "crew" : "lounge";

  const [eventsRes, signupsRes, pinsRes, crewsData, alertsRes] = await Promise.all([
    db.from("crew_shared_marathons").select("*").eq("is_hidden", false).order("event_date", { ascending: true }),
    db
      .from("crew_shared_marathon_signups")
      .select("id, event_id, member_id, distances, created_at, updated_at, member:crew_members(name, crew_id)")
      .order("created_at", { ascending: true }),
    crew
      ? db.from("crew_pinned_marathons").select("event_id").eq("crew_id", crew.id)
      : Promise.resolve({ data: [], error: null }),
    db.from("crews").select("id, name, color"),
    viewer
      ? db.from("marathon_alert_subscriptions").select("event_id").eq("member_id", viewer.id)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (eventsRes.error) console.error("[shared-marathon] load events", eventsRes.error.message);
  if (signupsRes.error) console.error("[shared-marathon] load signups", signupsRes.error.message);
  if (pinsRes.error) console.error("[shared-marathon] load pins", pinsRes.error.message);
  if (alertsRes.error) console.error("[shared-marathon] load alerts", alertsRes.error.message);

  const crewLookup = new Map(
    ((crewsData.data as { id: string; name: string; color: string }[]) ?? []).map((c) => [c.id, c]),
  );
  const pinnedIds = new Set(((pinsRes.data as { event_id: string }[]) ?? []).map((p) => p.event_id));
  const alertIds = new Set(((alertsRes.data as { event_id: string }[]) ?? []).map((a) => a.event_id));

  const signupsByEvent = new Map<string, SharedMarathonSignupView[]>();
  for (const row of (signupsRes.data ?? []) as SignupJoinRow[]) {
    const member = memberOf(row.member);
    const memberCrew = member?.crew_id ? crewLookup.get(member.crew_id) ?? null : null;
    const list = signupsByEvent.get(row.event_id) ?? [];
    list.push({
      member_id: row.member_id,
      member_name: member?.name ?? "크루원",
      crew_id: member?.crew_id ?? null,
      crew_name: memberCrew?.name ?? null,
      crew_color: memberCrew?.color ?? null,
      signed_at: row.created_at,
      distances: normalizeSharedDistances(row.distances),
    });
    signupsByEvent.set(row.event_id, list);
  }

  const rawRows = ((eventsRes.data ?? []) as CrewSharedMarathonRow[])
    .filter((row) => Boolean(row.title?.trim()))
    .filter((row) => normalizeStatus(row.status) !== "cancelled");

  let lastSyncedAt: string | null = null;
  for (const row of rawRows) {
    if (row.synced_at && (!lastSyncedAt || row.synced_at > lastSyncedAt)) lastSyncedAt = row.synced_at;
  }

  const events: SharedMarathonEventView[] = rawRows
    .map((row) => {
      const eventDate = String(row.event_date).slice(0, 10);
      const { day_label, days_until } = formatSharedMarathonDayLabel(eventDate, todayKey);
      const signups = signupsByEvent.get(row.id) ?? [];
      const mine = viewer ? signups.find((s) => s.member_id === viewer.id) : undefined;
      const distances = resolveSharedDistanceOptions(row.distances);
      const registrationUrl = row.registration_url?.trim() || row.homepage_url?.trim() || "";
      const infoUrl = row.detail_url?.trim() || "";
      return {
        id: row.id,
        source_key: row.source_key ?? null,
        title: row.title.trim(),
        event_date: eventDate,
        event_date_label: formatSharedMarathonDateLabel(eventDate),
        weekday_label: sharedMarathonWeekdayLabel(eventDate),
        day_label,
        days_until,
        is_past: days_until < 0,
        region: row.region ?? "",
        location_label: row.location_label ?? "",
        registration_url: registrationUrl || null,
        registration_href: resolveSharedMarathonHref(registrationUrl),
        registration_info_href: resolveSharedMarathonHref(infoUrl),
        registration_end_date: row.registration_end_date ? String(row.registration_end_date).slice(0, 10) : null,
        registration_period: row.registration_period?.trim() || null,
        distances,
        status: normalizeStatus(row.status),
        organizer: row.organizer?.trim() || null,
        notes: row.notes ?? "",
        is_crew_pinned: mode === "crew" && pinnedIds.has(row.id),
        signup_count: signups.length,
        signups,
        is_signed_up: Boolean(mine),
        my_distances: mine?.distances ?? [],
        is_alert_subscribed: alertIds.has(row.id),
      };
    })
    .sort(compareSharedMarathonEvents);

  const canPinCrew = Boolean(
    crew && viewer && viewer.crew_id === crew.id && isCrewManager(viewer),
  );

  return {
    mode,
    crewId: crew?.id ?? null,
    crewName: crew?.name ?? null,
    viewerMemberId: viewer?.id ?? null,
    viewerName: viewer?.name ?? null,
    viewerCrewId: viewer?.crew_id ?? null,
    viewerCrewName: viewer && viewer.crew_id ? crewLookup.get(viewer.crew_id)?.name ?? null : null,
    isLoggedIn: Boolean(viewer),
    canPinCrew,
    events,
    lastSyncedAt,
    todayKey,
  };
}

async function loadEventForSignup(eventId: string) {
  const db = getDb();
  const { data, error } = await db
    .from("crew_shared_marathons")
    .select("id, title, status, distances, is_hidden")
    .eq("id", eventId)
    .maybeSingle();
  if (error || !data) return null;
  return data as Pick<CrewSharedMarathonRow, "id" | "title" | "status" | "distances" | "is_hidden">;
}

function validateDistancesForEvent(
  event: Pick<CrewSharedMarathonRow, "distances">,
  input: unknown,
): { ok: true; distances: string[] } | { ok: false; error: string } {
  const allowed = resolveSharedDistanceOptions(event.distances);
  const picked = normalizeSharedDistances(input).filter((d) => allowed.includes(d));
  if (picked.length === 0) return { ok: false, error: "참가할 종목을 하나 이상 선택해주세요." };
  return { ok: true, distances: picked };
}

export async function toggleSharedMarathonSignup(
  actor: CrewMemberRow,
  eventId: string,
  distancesInput?: unknown,
): Promise<
  SharedMarathonResult<{
    signedUp: boolean;
    signupCount: number;
    distances: string[];
    signups: SharedMarathonSignupView[];
    memberId: string;
    memberName: string;
  }>
> {
  const db = getDb();
  const event = await loadEventForSignup(eventId);
  if (!event) return { ok: false, error: "대회를 찾을 수 없습니다." };
  if (event.is_hidden || normalizeStatus(event.status) === "cancelled") {
    return { ok: false, error: "참여할 수 없는 대회입니다." };
  }

  const crewLookup = await fetchCrewLookup();
  const { data: existing } = await db
    .from("crew_shared_marathon_signups")
    .select("id")
    .eq("event_id", event.id)
    .eq("member_id", actor.id)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await db.from("crew_shared_marathon_signups").delete().eq("id", existing.id);
    if (error) return { ok: false, error: "참여 취소에 실패했습니다." };
    const signups = await fetchEventSignups(event.id, crewLookup);
    return {
      ok: true,
      signedUp: false,
      signupCount: signups.length,
      distances: [],
      signups,
      memberId: actor.id,
      memberName: actor.name,
    };
  }

  const validated = validateDistancesForEvent(event, distancesInput);
  if (!validated.ok) return { ok: false, error: validated.error };
  const { error: insertError } = await db.from("crew_shared_marathon_signups").insert({
    event_id: event.id,
    member_id: actor.id,
    distances: validated.distances,
  });
  if (insertError) {
    console.error("[shared-marathon] toggle insert", insertError.message);
    return { ok: false, error: "참여 신청에 실패했습니다." };
  }
  const signups = await fetchEventSignups(event.id, crewLookup);
  return {
    ok: true,
    signedUp: true,
    signupCount: signups.length,
    distances: validated.distances,
    signups,
    memberId: actor.id,
    memberName: actor.name,
  };
}

export async function toggleSharedMarathonAlert(
  actor: CrewMemberRow,
  eventId: string,
): Promise<SharedMarathonResult<{ subscribed: boolean }>> {
  const db = getDb();
  const event = await loadEventForSignup(eventId);
  if (!event) return { ok: false, error: "대회를 찾을 수 없습니다." };
  if (event.is_hidden || normalizeStatus(event.status) === "cancelled") {
    return { ok: false, error: "알림을 받을 수 없는 대회입니다." };
  }
  const { data: existing } = await db
    .from("marathon_alert_subscriptions")
    .select("id")
    .eq("event_id", event.id)
    .eq("member_id", actor.id)
    .maybeSingle();
  if (existing?.id) {
    const { error } = await db.from("marathon_alert_subscriptions").delete().eq("id", existing.id);
    if (error) return { ok: false, error: "접수 알림 해제에 실패했습니다." };
    return { ok: true, subscribed: false };
  }
  const { error } = await db.from("marathon_alert_subscriptions").insert({
    event_id: event.id,
    member_id: actor.id,
  });
  if (error && error.code !== "23505") {
    console.error("[shared-marathon] alert insert", error.message);
    return { ok: false, error: "접수 알림 신청에 실패했습니다." };
  }
  return { ok: true, subscribed: true };
}

export async function updateSharedMarathonSignupDistances(
  actor: CrewMemberRow,
  eventId: string,
  distancesInput: unknown,
): Promise<
  SharedMarathonResult<{
    distances: string[];
    signupCount: number;
    signups: SharedMarathonSignupView[];
  }>
> {
  const db = getDb();
  const event = await loadEventForSignup(eventId);
  if (!event) return { ok: false, error: "대회를 찾을 수 없습니다." };
  const validated = validateDistancesForEvent(event, distancesInput);
  if (!validated.ok) return { ok: false, error: validated.error };

  const { data: existing } = await db
    .from("crew_shared_marathon_signups")
    .select("id")
    .eq("event_id", event.id)
    .eq("member_id", actor.id)
    .maybeSingle();
  if (!existing?.id) return { ok: false, error: "먼저 참여 신청을 해주세요." };

  const { error } = await db
    .from("crew_shared_marathon_signups")
    .update({ distances: validated.distances, updated_at: new Date().toISOString() })
    .eq("id", existing.id);
  if (error) return { ok: false, error: "종목 변경에 실패했습니다." };
  const crewLookup = await fetchCrewLookup();
  const signups = await fetchEventSignups(event.id, crewLookup);
  return { ok: true, distances: validated.distances, signupCount: signups.length, signups };
}

export async function toggleCrewPinnedMarathon(
  crewId: string,
  actor: CrewMemberRow,
  eventId: string,
): Promise<SharedMarathonResult<{ pinned: boolean }>> {
  if (!isCrewManager(actor) || actor.crew_id !== crewId) {
    return { ok: false, error: "크루장·운영진만 대회를 상단 고정할 수 있습니다." };
  }
  const db = getDb();
  const event = await loadEventForSignup(eventId);
  if (!event) return { ok: false, error: "대회를 찾을 수 없습니다." };

  const { data: existing } = await db
    .from("crew_pinned_marathons")
    .select("id")
    .eq("crew_id", crewId)
    .eq("event_id", eventId)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await db.from("crew_pinned_marathons").delete().eq("id", existing.id);
    if (error) return { ok: false, error: "고정 해제에 실패했습니다." };
    return { ok: true, pinned: false };
  }

  const { error } = await db.from("crew_pinned_marathons").insert({
    crew_id: crewId,
    event_id: eventId,
    pinned_by: actor.id,
  });
  if (error) {
    if (error.code === "23505") return { ok: true, pinned: true };
    console.error("[shared-marathon] pin insert", error.message);
    return { ok: false, error: "상단 고정에 실패했습니다." };
  }
  return { ok: true, pinned: true };
}

export { sharedMarathonStatusLabel };
