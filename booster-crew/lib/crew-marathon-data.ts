import { todayKstDateKey } from "@/lib/kst";
import { isCrewManager } from "@/lib/crew-training-data";
import { getDb } from "@/lib/supabase";
import {
  compareMarathonEventsForDisplay,
  formatMarathonDayLabel,
  formatMarathonEventDateLabel,
  marathonWeekdayLabel,
  normalizeMarathonDate,
  normalizeMarathonDistances,
  resolveMarathonEventDistanceOptions,
  resolveMarathonRegistrationHref,
  type MarathonBundle,
  type MarathonDistance,
  type MarathonEventInput,
  type MarathonEventView,
  type MarathonMemberOption,
  type MarathonSignupView,
} from "@/lib/marathon-shared";
import type {
  CrewMarathonEventRow,
  CrewMarathonSignupRow,
  CrewMemberRow,
  CrewRow,
} from "@/lib/types";

type MarathonSignupJoinRow = CrewMarathonSignupRow & {
  member: { name: string } | { name: string }[] | null;
};

export type MarathonResult<T = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

function memberNameOf(raw: MarathonSignupJoinRow["member"]): string {
  if (!raw) return "크루원";
  const name = Array.isArray(raw) ? raw[0]?.name : raw.name;
  return typeof name === "string" && name.trim() ? name.trim() : "크루원";
}

function signupView(row: MarathonSignupJoinRow): MarathonSignupView {
  return {
    member_id: row.member_id,
    member_name: memberNameOf(row.member),
    signed_at: row.created_at,
    distances: normalizeMarathonDistances(row.distances),
  };
}

function sortMembers(rows: CrewMemberRow[]): MarathonMemberOption[] {
  const order: Record<string, number> = { owner: 0, manager: 1, member: 2 };
  return rows
    .map((m) => ({ id: m.id, name: m.name, crew_role: m.crew_role }))
    .sort((a, b) => (order[a.crew_role] ?? 3) - (order[b.crew_role] ?? 3) || a.name.localeCompare(b.name, "ko"));
}

async function fetchEventSignups(crewId: string, eventId: string): Promise<MarathonSignupView[]> {
  const db = getDb();
  const { data, error } = await db
    .from("crew_marathon_signups")
    .select("id, crew_id, event_id, member_id, distances, created_at, updated_at, member:crew_members(name)")
    .eq("crew_id", crewId)
    .eq("event_id", eventId)
    .order("created_at", { ascending: true });
  if (error) {
    console.error("[crew-marathon] fetchEventSignups", error.message);
    return [];
  }
  return ((data ?? []) as MarathonSignupJoinRow[]).map(signupView);
}

export async function loadMarathonBundle(crew: CrewRow, viewer: CrewMemberRow): Promise<MarathonBundle> {
  const db = getDb();
  const [eventsRes, signupsRes, membersRes] = await Promise.all([
    db
      .from("crew_marathon_events")
      .select("*")
      .eq("crew_id", crew.id)
      .order("event_date", { ascending: true }),
    db
      .from("crew_marathon_signups")
      .select("id, crew_id, event_id, member_id, distances, created_at, updated_at, member:crew_members(name)")
      .eq("crew_id", crew.id)
      .order("created_at", { ascending: true }),
    db
      .from("crew_members")
      .select("id, name, crew_role")
      .eq("crew_id", crew.id)
      .eq("join_status", "approved")
      .order("created_at", { ascending: true }),
  ]);
  if (eventsRes.error) console.error("[crew-marathon] load events", eventsRes.error.message);
  if (signupsRes.error) console.error("[crew-marathon] load signups", signupsRes.error.message);

  const canEdit = isCrewManager(viewer);
  const todayKey = todayKstDateKey();
  const signupsByEvent = new Map<string, MarathonSignupView[]>();
  for (const row of (signupsRes.data ?? []) as MarathonSignupJoinRow[]) {
    const list = signupsByEvent.get(row.event_id) ?? [];
    list.push(signupView(row));
    signupsByEvent.set(row.event_id, list);
  }

  const events: MarathonEventView[] = ((eventsRes.data ?? []) as CrewMarathonEventRow[])
    .filter((row) => canEdit || !row.is_hidden)
    .filter((row) => Boolean(row.title?.trim()))
    .map((row) => {
      const eventDate = String(row.event_date).slice(0, 10);
      const { day_label, days_until } = formatMarathonDayLabel(eventDate, todayKey);
      const signups = signupsByEvent.get(row.id) ?? [];
      const mine = signups.find((s) => s.member_id === viewer.id);
      const distances = normalizeMarathonDistances(row.distances);
      return {
        id: row.id,
        title: row.title,
        event_date: eventDate,
        event_date_label: formatMarathonEventDateLabel(eventDate),
        weekday_label: marathonWeekdayLabel(eventDate),
        day_label,
        days_until,
        is_past: days_until < 0,
        location_label: row.location_label ?? "",
        region: row.region ?? "",
        registration_url: row.registration_url?.trim() || null,
        registration_href: resolveMarathonRegistrationHref(row.registration_url),
        registration_end_date: row.registration_end_date ? String(row.registration_end_date).slice(0, 10) : null,
        distances,
        available_distances: resolveMarathonEventDistanceOptions(distances),
        notes: row.notes ?? "",
        is_pinned: Boolean(row.is_pinned),
        is_hidden: Boolean(row.is_hidden),
        signup_count: signups.length,
        signups,
        is_signed_up: Boolean(mine),
        my_distances: mine?.distances ?? [],
      };
    })
    .sort(compareMarathonEventsForDisplay);

  return {
    crewId: crew.id,
    crewName: crew.name,
    events,
    canEdit,
    members: sortMembers((membersRes.data ?? []) as CrewMemberRow[]),
    viewerMemberId: viewer.id,
    viewerName: viewer.name,
  };
}

function normalizeEventInput(input: MarathonEventInput): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  const title = (input.title ?? "").trim().slice(0, 100);
  if (!title) return { ok: false, error: "대회 이름을 입력해주세요." };
  const eventDate = normalizeMarathonDate(input.event_date);
  if (!eventDate) return { ok: false, error: "대회 날짜를 정확히 입력해주세요." };
  const registrationEnd = input.registration_end_date?.trim()
    ? normalizeMarathonDate(input.registration_end_date)
    : null;
  if (input.registration_end_date?.trim() && !registrationEnd) {
    return { ok: false, error: "접수 마감일을 정확히 입력해주세요." };
  }
  const distances = normalizeMarathonDistances(input.distances ?? []);
  return {
    ok: true,
    value: {
      title,
      event_date: eventDate,
      location_label: (input.location_label ?? "").trim().slice(0, 100),
      region: (input.region ?? "").trim().slice(0, 30),
      registration_url: (input.registration_url ?? "").trim().slice(0, 500),
      registration_end_date: registrationEnd,
      distances,
      notes: (input.notes ?? "").trim().slice(0, 600),
      is_pinned: Boolean(input.is_pinned),
      is_hidden: Boolean(input.is_hidden),
    },
  };
}

export async function saveMarathonEvent(
  crewId: string,
  actor: CrewMemberRow,
  input: MarathonEventInput,
): Promise<MarathonResult<{ eventId: string }>> {
  if (!isCrewManager(actor) || actor.crew_id !== crewId) {
    return { ok: false, error: "크루장·운영진만 대회 일정을 관리할 수 있습니다." };
  }
  const normalized = normalizeEventInput(input);
  if (!normalized.ok) return normalized;
  const db = getDb();
  const now = new Date().toISOString();
  const eventId = input.id?.trim();

  if (eventId) {
    const { data: existing } = await db
      .from("crew_marathon_events")
      .select("id")
      .eq("id", eventId)
      .eq("crew_id", crewId)
      .maybeSingle();
    if (!existing) return { ok: false, error: "대회를 찾을 수 없습니다." };
    const { error } = await db
      .from("crew_marathon_events")
      .update({ ...normalized.value, updated_at: now })
      .eq("id", eventId)
      .eq("crew_id", crewId);
    if (error) {
      console.error("[crew-marathon] update event", error.message);
      return { ok: false, error: "대회 일정을 수정하지 못했습니다." };
    }
    return { ok: true, eventId };
  }

  const { data, error } = await db
    .from("crew_marathon_events")
    .insert({ ...normalized.value, crew_id: crewId, created_by: actor.id, updated_at: now })
    .select("id")
    .maybeSingle();
  if (error || !data) {
    console.error("[crew-marathon] insert event", error?.message);
    return { ok: false, error: "대회 일정을 추가하지 못했습니다." };
  }
  return { ok: true, eventId: String((data as { id: string }).id) };
}

export async function deleteMarathonEvent(
  crewId: string,
  actor: CrewMemberRow,
  eventId: string,
): Promise<MarathonResult> {
  if (!isCrewManager(actor) || actor.crew_id !== crewId) {
    return { ok: false, error: "크루장·운영진만 대회 일정을 삭제할 수 있습니다." };
  }
  const db = getDb();
  const { error } = await db
    .from("crew_marathon_events")
    .delete()
    .eq("id", eventId)
    .eq("crew_id", crewId);
  if (error) return { ok: false, error: "대회 일정을 삭제하지 못했습니다." };
  return { ok: true };
}

export async function toggleMarathonPin(
  crewId: string,
  actor: CrewMemberRow,
  eventId: string,
): Promise<MarathonResult<{ pinned: boolean }>> {
  if (!isCrewManager(actor) || actor.crew_id !== crewId) {
    return { ok: false, error: "크루장·운영진만 고정할 수 있습니다." };
  }
  const db = getDb();
  const { data: existing } = await db
    .from("crew_marathon_events")
    .select("id, is_pinned")
    .eq("id", eventId)
    .eq("crew_id", crewId)
    .maybeSingle();
  if (!existing) return { ok: false, error: "대회를 찾을 수 없습니다." };
  const pinned = !(existing as { is_pinned: boolean }).is_pinned;
  const { error } = await db
    .from("crew_marathon_events")
    .update({ is_pinned: pinned, updated_at: new Date().toISOString() })
    .eq("id", eventId)
    .eq("crew_id", crewId);
  if (error) return { ok: false, error: "고정 상태를 바꾸지 못했습니다." };
  return { ok: true, pinned };
}

function validDistancesForEvent(event: { distances?: string[] | null; title?: string | null; notes?: string | null }, input: unknown): MarathonDistance[] {
  const allowed = resolveMarathonEventDistanceOptions(event.distances ?? []);
  return normalizeMarathonDistances(input).filter((d) => allowed.includes(d));
}

/** 크루원 본인 참가 신청/취소 토글 (이미 신청돼 있으면 취소) */
export async function toggleMarathonSignup(
  crewId: string,
  actor: CrewMemberRow,
  eventId: string,
  distancesInput?: unknown,
): Promise<
  MarathonResult<{
    signedUp: boolean;
    signupCount: number;
    distances: MarathonDistance[];
    signups: MarathonSignupView[];
  }>
> {
  if (actor.crew_id !== crewId) return { ok: false, error: "이 크루의 크루원만 참가 신청할 수 있습니다." };
  const db = getDb();
  const { data: eventData, error: eventError } = await db
    .from("crew_marathon_events")
    .select("id, title, notes, distances, is_hidden")
    .eq("id", eventId)
    .eq("crew_id", crewId)
    .maybeSingle();
  if (eventError || !eventData) return { ok: false, error: "대회를 찾을 수 없습니다." };
  const event = eventData as Pick<CrewMarathonEventRow, "id" | "title" | "notes" | "distances" | "is_hidden">;
  if (event.is_hidden || !event.title?.trim()) return { ok: false, error: "참여할 수 없는 대회입니다." };

  const { data: existing } = await db
    .from("crew_marathon_signups")
    .select("id")
    .eq("event_id", event.id)
    .eq("member_id", actor.id)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await db.from("crew_marathon_signups").delete().eq("id", existing.id);
    if (error) return { ok: false, error: "참여 취소에 실패했습니다." };
    const signups = await fetchEventSignups(crewId, event.id);
    return { ok: true, signedUp: false, signupCount: signups.length, distances: [], signups };
  }

  const distances = validDistancesForEvent(event, distancesInput);
  if (distances.length === 0) return { ok: false, error: "참가할 종목을 하나 이상 선택해주세요." };
  const { error: insertError } = await db.from("crew_marathon_signups").insert({
    crew_id: crewId,
    event_id: event.id,
    member_id: actor.id,
    distances,
  });
  if (insertError) {
    console.error("[crew-marathon] toggle insert", insertError.message);
    return { ok: false, error: "참여 신청에 실패했습니다." };
  }
  const signups = await fetchEventSignups(crewId, event.id);
  return { ok: true, signedUp: true, signupCount: signups.length, distances, signups };
}

export async function updateMarathonSignupDistances(
  crewId: string,
  actor: CrewMemberRow,
  eventId: string,
  distancesInput: unknown,
): Promise<MarathonResult<{ distances: MarathonDistance[]; signupCount: number; signups: MarathonSignupView[] }>> {
  if (actor.crew_id !== crewId) return { ok: false, error: "이 크루의 크루원만 변경할 수 있습니다." };
  const db = getDb();
  const { data: eventData } = await db
    .from("crew_marathon_events")
    .select("id, title, notes, distances")
    .eq("id", eventId)
    .eq("crew_id", crewId)
    .maybeSingle();
  if (!eventData) return { ok: false, error: "대회를 찾을 수 없습니다." };
  const event = eventData as Pick<CrewMarathonEventRow, "id" | "title" | "notes" | "distances">;
  const distances = validDistancesForEvent(event, distancesInput);
  if (distances.length === 0) return { ok: false, error: "참가할 종목을 하나 이상 선택해주세요." };

  const { data: existing } = await db
    .from("crew_marathon_signups")
    .select("id")
    .eq("event_id", event.id)
    .eq("member_id", actor.id)
    .maybeSingle();
  if (!existing?.id) return { ok: false, error: "먼저 참여 신청을 해주세요." };

  const { error } = await db
    .from("crew_marathon_signups")
    .update({ distances, updated_at: new Date().toISOString() })
    .eq("id", existing.id);
  if (error) return { ok: false, error: "종목 변경에 실패했습니다." };
  const signups = await fetchEventSignups(crewId, event.id);
  return { ok: true, distances, signupCount: signups.length, signups };
}

export async function staffAddMarathonSignup(
  crewId: string,
  actor: CrewMemberRow,
  eventId: string,
  memberId: string,
  distancesInput: unknown,
): Promise<MarathonResult<{ alreadySignedUp: boolean; signupCount: number; signups: MarathonSignupView[] }>> {
  if (!isCrewManager(actor) || actor.crew_id !== crewId) {
    return { ok: false, error: "크루장·운영진만 참가자를 추가할 수 있습니다." };
  }
  const db = getDb();
  const { data: eventData } = await db
    .from("crew_marathon_events")
    .select("id, title, notes, distances")
    .eq("id", eventId)
    .eq("crew_id", crewId)
    .maybeSingle();
  if (!eventData) return { ok: false, error: "대회를 찾을 수 없습니다." };
  const event = eventData as Pick<CrewMarathonEventRow, "id" | "title" | "notes" | "distances">;
  const distances = validDistancesForEvent(event, distancesInput);
  if (distances.length === 0) return { ok: false, error: "참가 종목을 하나 이상 선택해주세요." };

  const { data: target } = await db
    .from("crew_members")
    .select("id")
    .eq("id", memberId)
    .eq("crew_id", crewId)
    .eq("join_status", "approved")
    .maybeSingle();
  if (!target) return { ok: false, error: "크루원을 찾을 수 없습니다." };

  const { data: existing } = await db
    .from("crew_marathon_signups")
    .select("id")
    .eq("event_id", event.id)
    .eq("member_id", memberId)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await db
      .from("crew_marathon_signups")
      .update({ distances, updated_at: new Date().toISOString() })
      .eq("id", existing.id);
    if (error) return { ok: false, error: "참가자 종목 변경에 실패했습니다." };
    const signups = await fetchEventSignups(crewId, event.id);
    return { ok: true, alreadySignedUp: true, signupCount: signups.length, signups };
  }

  const { error } = await db.from("crew_marathon_signups").insert({
    crew_id: crewId,
    event_id: event.id,
    member_id: memberId,
    distances,
  });
  if (error) {
    console.error("[crew-marathon] staff add", error.message);
    return { ok: false, error: "참가자 추가에 실패했습니다." };
  }
  const signups = await fetchEventSignups(crewId, event.id);
  return { ok: true, alreadySignedUp: false, signupCount: signups.length, signups };
}

export async function staffRemoveMarathonSignup(
  crewId: string,
  actor: CrewMemberRow,
  eventId: string,
  memberId: string,
): Promise<MarathonResult<{ signupCount: number; signups: MarathonSignupView[] }>> {
  if (!isCrewManager(actor) || actor.crew_id !== crewId) {
    return { ok: false, error: "크루장·운영진만 참가자를 삭제할 수 있습니다." };
  }
  const db = getDb();
  const { error } = await db
    .from("crew_marathon_signups")
    .delete()
    .eq("crew_id", crewId)
    .eq("event_id", eventId)
    .eq("member_id", memberId);
  if (error) return { ok: false, error: "참가자 삭제에 실패했습니다." };
  const signups = await fetchEventSignups(crewId, eventId);
  return { ok: true, signupCount: signups.length, signups };
}
