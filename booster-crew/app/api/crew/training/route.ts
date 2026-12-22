import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { getSession, isApprovedMember } from "@/lib/auth";
import {
  deleteTrainingPlace,
  deleteTrainingSnapshot,
  isCrewManager,
  loadTrainingWeekBundle,
  saveTrainingPlace,
  saveTrainingTemplate,
  saveTrainingWeek,
  staffAddTrainingSignup,
  staffRemoveTrainingSignup,
  toggleTrainingAttendance,
  toggleTrainingSignup,
} from "@/lib/crew-training-data";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";

async function requireCrewSession(crewId: string) {
  const session = await getSession();
  if (!session) return { error: jsonError("로그인이 필요합니다.", 401) } as const;
  if (!crewId || session.member.crew_id !== crewId || session.crew?.id !== crewId || !isApprovedMember(session.member)) {
    return { error: jsonError("이 크루의 크루원만 이용할 수 있습니다.", 403) } as const;
  }
  return { session, crew: session.crew, member: session.member } as const;
}

async function resolveCrew(crewId: string): Promise<CrewRow | null> {
  const db = getDb();
  const { data } = await db.from("crews").select("*").eq("id", crewId).maybeSingle();
  return (data as CrewRow | null) ?? null;
}

/** 주간 훈련표 주차 묶음 조회 — 크루 내부 전용(해당 크루원만) */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const crewId = (url.searchParams.get("crewId") ?? "").trim();
  const week = url.searchParams.get("week");
  const auth = await requireCrewSession(crewId);
  if ("error" in auth) return auth.error;

  const crew = await resolveCrew(crewId);
  if (!crew) return jsonError("크루를 찾을 수 없습니다.", 404);

  const bundle = await loadTrainingWeekBundle(crew, auth.member, week);
  return jsonOk({ bundle });
}

export async function POST(request: Request) {
  const body = await readJsonBody(request);
  const crewId = str(body.crewId);
  const action = str(body.action);
  const auth = await requireCrewSession(crewId);
  if ("error" in auth) return auth.error;
  const { member } = auth;

  const crew = await resolveCrew(crewId);
  if (!crew) return jsonError("크루를 찾을 수 없습니다.", 404);

  const weekParam = str(body.weekStart) || null;
  const managerOnlyActions = new Set([
    "save-week",
    "save-place",
    "delete-place",
    "save-template",
    "delete-snapshot",
    "staff-add-signup",
    "staff-remove-signup",
    "toggle-attendance",
  ]);
  if (managerOnlyActions.has(action) && !isCrewManager(member)) {
    return jsonError("크루장·운영진만 훈련표를 수정할 수 있습니다.", 403);
  }

  switch (action) {
    case "save-week": {
      const result = await saveTrainingWeek(crewId, member, weekParam, body.days);
      if (!result.ok) return jsonError(result.error);
      const bundle = await loadTrainingWeekBundle(crew, member, result.weekStart);
      return jsonOk({ bundle });
    }
    case "toggle-signup": {
      const dayId = str(body.dayId);
      if (!dayId) return jsonError("훈련 일정을 선택해 주세요.");
      const result = await toggleTrainingSignup(crewId, member, dayId);
      if (!result.ok) return jsonError(result.error);
      return jsonOk({
        signedUp: result.signedUp,
        signupCount: result.signupCount,
        signups: result.signups,
      });
    }
    case "staff-add-signup": {
      const dayId = str(body.dayId);
      const targetMemberId = str(body.memberId);
      if (!dayId || !targetMemberId) return jsonError("추가할 크루원을 선택해 주세요.");
      const result = await staffAddTrainingSignup(crewId, member, dayId, targetMemberId);
      if (!result.ok) return jsonError(result.error);
      return jsonOk({
        alreadySignedUp: result.alreadySignedUp,
        signupCount: result.signupCount,
        signups: result.signups,
      });
    }
    case "staff-remove-signup": {
      const dayId = str(body.dayId);
      const targetMemberId = str(body.memberId);
      if (!dayId || !targetMemberId) return jsonError("삭제할 크루원을 선택해 주세요.");
      const result = await staffRemoveTrainingSignup(crewId, member, dayId, targetMemberId);
      if (!result.ok) return jsonError(result.error);
      return jsonOk({ signupCount: result.signupCount, signups: result.signups });
    }
    case "toggle-attendance": {
      const dayId = str(body.dayId);
      const targetMemberId = str(body.memberId);
      if (!dayId || !targetMemberId) return jsonError("출석을 인정할 크루원을 선택해 주세요.");
      const result = await toggleTrainingAttendance(crewId, member, dayId, targetMemberId);
      if (!result.ok) return jsonError(result.error);
      return jsonOk({ attended: result.attended, attendedMemberIds: result.attendedMemberIds });
    }
    case "save-place": {
      const result = await saveTrainingPlace(crewId, member, {
        location_label: str(body.location_label),
        map_url: str(body.map_url),
      });
      if (!result.ok) return jsonError(result.error);
      const bundle = await loadTrainingWeekBundle(crew, member, weekParam);
      return jsonOk({ place: result.place, bundle });
    }
    case "delete-place": {
      const placeId = str(body.placeId);
      if (!placeId) return jsonError("삭제할 장소를 선택해 주세요.");
      const result = await deleteTrainingPlace(crewId, member, placeId);
      if (!result.ok) return jsonError(result.error);
      const bundle = await loadTrainingWeekBundle(crew, member, weekParam);
      return jsonOk({ bundle });
    }
    case "save-template": {
      const result = await saveTrainingTemplate(crewId, member, str(body.name), body.days);
      if (!result.ok) return jsonError(result.error);
      const bundle = await loadTrainingWeekBundle(crew, member, weekParam);
      return jsonOk({ snapshot: result.snapshot, bundle });
    }
    case "delete-snapshot": {
      const snapshotId = str(body.snapshotId);
      if (!snapshotId) return jsonError("삭제할 저장 항목을 선택해 주세요.");
      const result = await deleteTrainingSnapshot(crewId, member, snapshotId);
      if (!result.ok) return jsonError(result.error);
      const bundle = await loadTrainingWeekBundle(crew, member, weekParam);
      return jsonOk({ bundle });
    }
    default:
      return jsonError("알 수 없는 요청입니다.");
  }
}
