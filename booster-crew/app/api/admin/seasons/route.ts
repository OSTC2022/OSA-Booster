import { jsonError, jsonOk, num, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { getSeasonById, syncSeasonStates } from "@/lib/data";
import { addDaysToDateKey, todayKstDateKey } from "@/lib/kst";
import {
  parseSeasonDateTimeInput,
  seasonDateColumns,
  seasonPhase,
} from "@/lib/season";
import { ACTIVITY_CATEGORIES } from "@/lib/rules";
import { getDb } from "@/lib/supabase";
import type { CrewSeasonRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * 시즌 생성/수정/시작/종료 (플랫폼 관리자)
 *  · action: create | update | start(지금 바로 시작) | end(지금 종료)
 *  · 시작·종료 일시는 KST 현지시각("YYYY-MM-DDTHH:mm") 또는 ISO 문자열.
 *  · starts_at <= now < ends_at 인 동안에만 시즌 집계가 열린다.
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 시즌을 관리할 수 있습니다.", 403);
  }

  const body = await readJsonBody(request);
  const action = str(body.action) || "create";
  const id = str(body.id);
  const db = getDb();
  const now = new Date();
  const nowIso = now.toISOString();

  // ── 수동 시작 / 종료 ─────────────────────────────────────
  if (action === "start" || action === "end") {
    if (!id) return jsonError("시즌을 찾을 수 없습니다.");
    const season = await getSeasonById(id);
    if (!season) return jsonError("시즌을 찾을 수 없습니다.", 404);
    const phase = seasonPhase(season, now);

    if (action === "start") {
      if (phase === "ended") {
        return jsonError("이미 종료된 시즌입니다. 종료 일시를 이후로 늘려 다시 예약해 주세요.");
      }
      if (phase === "active") return jsonError("이미 진행 중인 시즌입니다.");
      const today = todayKstDateKey(now);
      const { error } = await db
        .from("crew_seasons")
        .update({
          starts_at: nowIso,
          start_date: today,
          status: "active",
          activated_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", id);
      if (error) return jsonError(error.message, 500);
      return jsonOk({ seasonId: id, status: "active", startsAt: nowIso });
    }

    // action === "end"
    if (phase === "scheduled") {
      return jsonError("아직 시작하지 않은 시즌은 종료할 수 없습니다.");
    }
    if (phase === "ended") return jsonError("이미 종료된 시즌입니다.");
    const today = todayKstDateKey(now);
    const { error } = await db
      .from("crew_seasons")
      .update({
        ends_at: nowIso,
        end_date: today,
        status: "ended",
        ended_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", id);
    if (error) return jsonError(error.message, 500);
    return jsonOk({ seasonId: id, status: "ended", endsAt: nowIso });
  }

  // ── 생성 / 수정 ─────────────────────────────────────────
  const name = str(body.name);
  const isActive = body.isActive !== false;

  const startInput =
    body.startsAt ?? (str(body.startDate) ? `${str(body.startDate)}T00:00` : "");
  const endInput =
    body.endsAt ??
    (str(body.endDate) ? `${addDaysToDateKey(str(body.endDate), 1)}T00:00` : "");
  const startsAt = parseSeasonDateTimeInput(startInput);
  const endsAt = parseSeasonDateTimeInput(endInput);

  if (name.length < 2) return jsonError("시즌 이름을 입력해 주세요.");
  if (!startsAt || !endsAt) return jsonError("시작·종료 일시를 정확히 입력해 주세요.");
  if (endsAt.getTime() <= startsAt.getTime()) {
    return jsonError("종료 일시는 시작 일시보다 뒤여야 합니다.");
  }
  if (endsAt.getTime() <= now.getTime()) {
    return jsonError("종료 일시는 현재 시각보다 뒤로 설정해 주세요.");
  }

  const rawAllowed = Array.isArray(body.allowedTypes) ? (body.allowedTypes as unknown[]) : [];
  const allowedTypes = rawAllowed
    .map((t) => String(t))
    .filter((t) => (ACTIVITY_CATEGORIES as readonly string[]).includes(t));
  if (allowedTypes.length === 0) return jsonError("인정 종목을 하나 이상 선택해 주세요.");

  // 룰은 "설정했을 때만" 적용된다 — 비우면 NULL(미설정: 최소 거리 없음 · 일일 상한 없음 · 주말 배수 1배).
  // 이 룰은 진행 중 시즌에 참전한 크루의 시즌/대항전 점수(season_counted_km)에만 쓰인다.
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

  const { startDate, endDate } = seasonDateColumns(startsAt, endsAt);
  const phase = seasonPhase(
    {
      start_date: startDate,
      end_date: endDate,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      is_active: isActive,
    },
    now,
  );
  const status = phase === "active" ? "active" : phase === "scheduled" ? "scheduled" : "ended";

  const row = {
    name,
    start_date: startDate,
    end_date: endDate,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    status,
    allowed_types: allowedTypes,
    min_distance_km: minDistanceKm,
    daily_max_km: dailyMaxKm,
    weekend_bonus_multiplier: weekendBonusMultiplier,
    is_active: isActive,
    updated_at: nowIso,
  };

  if (action === "update") {
    if (!id) return jsonError("수정할 시즌을 찾을 수 없습니다.");
    const existing = (await getSeasonById(id)) as CrewSeasonRow | null;
    if (!existing) return jsonError("시즌을 찾을 수 없습니다.", 404);
    const updateRow: Record<string, unknown> = { ...row };
    if (status === "active" && existing.status !== "active") updateRow.activated_at = nowIso;
    if (status === "ended" && existing.status !== "ended") updateRow.ended_at = nowIso;
    const { error } = await db.from("crew_seasons").update(updateRow).eq("id", id);
    if (error) return jsonError(error.message, 500);
    await syncSeasonStates(true);
    return jsonOk({ seasonId: id, status });
  }

  const insertRow = {
    ...row,
    activated_at: status === "active" ? nowIso : null,
  };
  const { data, error } = await db.from("crew_seasons").insert(insertRow).select("id").single();
  if (error || !data) return jsonError(error?.message ?? "시즌 생성에 실패했습니다.", 500);
  return jsonOk({ seasonId: (data as { id: string }).id, status });
}
