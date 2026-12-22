import { jsonError, jsonOk, num, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin, isPlatformAdmin, resolveManagedCrew } from "@/lib/auth";
import { getCurrentSeason } from "@/lib/data";
import { ACTIVITY_CATEGORIES } from "@/lib/rules";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 진행 중 시즌 참전/철회 + 크루별 룰 오버라이드 저장.
 * 오버라이드 값을 비우면(null) 시즌 기본 룰을 따른다.
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  // 본문에 crewId 가 있으면 그 크루(운영자 콘솔의 다른 크루) 기준 — 플랫폼 총관리자는 미소속 크루도 가능
  const managed = await resolveManagedCrew(auth.session, str(body.crewId));
  if (!managed) return jsonError("소속 크루가 없습니다.", 403);
  const { member, crew } = managed;
  if (!(isCrewAdmin(member) || isPlatformAdmin(member))) {
    return jsonError("크루장만 시즌 설정을 바꿀 수 있습니다.", 403);
  }

  const joined = body.joined === true;

  const current = await getCurrentSeason();
  if (!current) return jsonError("진행 중이거나 예정된 시즌이 없습니다.");
  if (current.phase === "ended") {
    return jsonError("종료된 시즌에는 참전·룰 변경을 할 수 없습니다.", 409);
  }
  const season = current.season;
  const db = getDb();

  if (!joined) {
    const { error } = await db
      .from("crew_season_entries")
      .delete()
      .eq("season_id", season.id)
      .eq("crew_id", crew.id);
    if (error) return jsonError(error.message, 500);
    return jsonOk({ joined: false });
  }

  // 개설 승인 대기(pending) 크루는 대항전 참전 불가 — 10명이 모여 정식 승인된 뒤 참전할 수 있다
  if (crew.approval_status !== "approved") {
    return jsonError("크루 개설 승인이 완료된 뒤 대항전에 참전할 수 있습니다.", 409);
  }

  const teamTargetKm = num(body.teamTargetKm) ?? 200;
  if (teamTargetKm < 0) return jsonError("팀 목표 거리를 확인해 주세요.");

  const rawAllowed = Array.isArray(body.allowedTypes) ? (body.allowedTypes as unknown[]) : null;
  const allowedTypes =
    rawAllowed === null
      ? null
      : rawAllowed.filter((t): t is string =>
          (ACTIVITY_CATEGORIES as readonly string[]).includes(String(t)),
        );

  const minDistanceKm = num(body.minDistanceKm);
  const dailyMaxKm = num(body.dailyMaxKm);
  const weekendBonusMultiplier = num(body.weekendBonusMultiplier);

  if (minDistanceKm !== null && (minDistanceKm < 0 || minDistanceKm > 100)) {
    return jsonError("최소 거리를 확인해 주세요.");
  }
  if (dailyMaxKm !== null && (dailyMaxKm <= 0 || dailyMaxKm > 500)) {
    return jsonError("일일 최대 인정 거리를 확인해 주세요.");
  }
  if (weekendBonusMultiplier !== null && (weekendBonusMultiplier < 1 || weekendBonusMultiplier > 3)) {
    return jsonError("주말 보너스 배율은 1~3 사이로 입력해 주세요.");
  }

  const { error } = await db.from("crew_season_entries").upsert(
    {
      season_id: season.id,
      crew_id: crew.id,
      team_target_km: teamTargetKm,
      allowed_types: allowedTypes && allowedTypes.length > 0 ? allowedTypes : null,
      min_distance_km: minDistanceKm,
      daily_max_km: dailyMaxKm,
      weekend_bonus_multiplier: weekendBonusMultiplier,
    },
    { onConflict: "season_id,crew_id" },
  );
  if (error) return jsonError(error.message, 500);
  return jsonOk({ joined: true });
}
