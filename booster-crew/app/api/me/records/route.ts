import type { NextRequest } from "next/server";

import { jsonError, jsonOk, num, readJsonBody, requireSession, str } from "@/lib/api";
import { getCompetitionMembership } from "@/lib/crew-memberships";
import { resolveManualRecordSeason, getSeasonEntry } from "@/lib/data";
import { todayKstDateKey } from "@/lib/kst";
import { evaluateRules, isActivityCategory, resolveRules } from "@/lib/rules";
import { getDb } from "@/lib/supabase";
import type { CrewMileageLogRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 비가민 러너용 수동 기록 등록 — 등록 시점에 크루 룰(크루대항전)을 적용한다 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  const body = await readJsonBody(request);
  const dateKey = str(body.date);
  const distanceKm = num(body.distanceKm);
  const durationMinutes = num(body.durationMinutes);
  const category = str(body.category);
  const memo = str(body.memo).slice(0, 200);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return jsonError("날짜를 선택해 주세요.");
  const today = todayKstDateKey();
  if (dateKey > today) return jsonError("미래 날짜의 기록은 등록할 수 없습니다.");
  if (distanceKm === null || distanceKm <= 0 || distanceKm > 300) {
    return jsonError("거리(km)를 0보다 크고 300 이하로 입력해 주세요.");
  }
  if (durationMinutes !== null && (durationMinutes < 0 || durationMinutes > 24 * 60)) {
    return jsonError("시간(분)을 확인해 주세요.");
  }
  if (!isActivityCategory(category)) return jsonError("종목을 선택해 주세요.");

  // 시작 전(scheduled)·종료 후(ended) 시즌에는 수동 기록을 집계하지 않는다 (서버단 차단)
  const { season, reason: seasonReason } = await resolveManualRecordSeason(dateKey);
  if (!season) return jsonError(seasonReason ?? "해당 날짜에 진행 중인 시즌이 없습니다.", 409);
  // 대항전·챌린지 실적은 회원당 '대항전 대표 크루' 1곳에만 집계된다 (이중 집계 방지)
  const competition = await getCompetitionMembership(member.id);
  if (!competition) return jsonError("대항전·챌린지 기록을 받을 대표 크루가 없습니다. 먼저 크루에 가입해 주세요.");
  const compCrewId = competition.crew_id;
  const compTeamId = competition.team_id ?? null;
  const entry = await getSeasonEntry(season.id, compCrewId);
  if (!entry) return jsonError("대항전 대표 크루가 이번 시즌에 참전하지 않았습니다.");

  const rules = resolveRules(season, entry);
  const db = getDb();
  const { data: todayLogs } = await db
    .from("crew_mileage_logs")
    .select("credited_km")
    .eq("member_id", member.id)
    .eq("activity_date", dateKey)
    .eq("mileage_counted", true);
  const creditedSoFarKm = ((todayLogs as { credited_km: number | string }[]) ?? []).reduce(
    (sum, row) => sum + Number(row.credited_km ?? 0),
    0,
  );

  const evaluation = evaluateRules({
    category,
    distanceKm,
    dateKey,
    rules,
    creditedSoFarKm,
  });
  if (!evaluation.accepted) {
    return jsonError(evaluation.reason ?? "룰에 맞지 않는 기록입니다.");
  }

  const { data: inserted, error } = await db
    .from("crew_mileage_logs")
    .insert({
      crew_id: compCrewId,
      member_id: member.id,
      season_id: season.id,
      team_id: compTeamId,
      activity_date: dateKey,
      distance_km: Math.round(distanceKm * 100) / 100,
      credited_km: evaluation.creditedKm,
      duration_seconds:
        durationMinutes !== null && durationMinutes > 0 ? Math.round(durationMinutes * 60) : null,
      activity_type: category,
      memo: memo || null,
      source: "manual",
      verification_status: "manual",
      rule_note: evaluation.note || null,
    })
    .select("*")
    .single();
  if (error || !inserted) {
    return jsonError(error?.message ?? "기록 저장에 실패했습니다.", 500);
  }

  return jsonOk({
    log: inserted as CrewMileageLogRow,
    evaluation,
  });
}

/** 본인이 직접 입력한 기록 삭제 (가민 자동 인증 기록은 삭제 불가) */
export async function DELETE(request: NextRequest) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  const id = (request.nextUrl.searchParams.get("id") ?? "").trim();
  if (!id) return jsonError("삭제할 기록을 찾을 수 없습니다.");
  const db = getDb();
  const { data } = await db
    .from("crew_mileage_logs")
    .select("*")
    .eq("id", id)
    .eq("member_id", member.id)
    .maybeSingle();
  const log = data as CrewMileageLogRow | null;
  if (!log) return jsonError("기록을 찾을 수 없습니다.", 404);
  if (log.source !== "manual") {
    return jsonError("가민 자동 인증 기록은 여기서 삭제할 수 없습니다.", 403);
  }
  const { error } = await db.from("crew_mileage_logs").delete().eq("id", id);
  if (error) return jsonError("삭제에 실패했습니다.", 500);
  return jsonOk();
}
