import { jsonError, jsonOk, num, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { isDateKey } from "@/lib/kst";
import { ACTIVITY_CATEGORIES } from "@/lib/rules";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 시즌 생성/수정 (플랫폼 관리자) */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 시즌을 관리할 수 있습니다.", 403);
  }

  const body = await readJsonBody(request);
  const action = str(body.action) || "create";
  const id = str(body.id);
  const name = str(body.name);
  const startDate = str(body.startDate);
  const endDate = str(body.endDate);
  const isActive = body.isActive !== false;

  if (name.length < 2) return jsonError("시즌 이름을 입력해 주세요.");
  if (!isDateKey(startDate) || !isDateKey(endDate)) return jsonError("기간을 정확히 입력해 주세요.");
  if (startDate > endDate) return jsonError("시작일이 종료일보다 늦습니다.");

  const rawAllowed = Array.isArray(body.allowedTypes) ? (body.allowedTypes as unknown[]) : [];
  const allowedTypes = rawAllowed
    .map((t) => String(t))
    .filter((t) => (ACTIVITY_CATEGORIES as readonly string[]).includes(t));
  if (allowedTypes.length === 0) return jsonError("인정 종목을 하나 이상 선택해 주세요.");

  const minDistanceKm = num(body.minDistanceKm) ?? 1;
  const dailyMaxKm = num(body.dailyMaxKm) ?? 20;
  const weekendBonusMultiplier = num(body.weekendBonusMultiplier) ?? 1;
  if (minDistanceKm < 0 || dailyMaxKm <= 0) return jsonError("거리 설정을 확인해 주세요.");
  if (weekendBonusMultiplier < 1 || weekendBonusMultiplier > 3) {
    return jsonError("주말 보너스 배율은 1~3 사이로 입력해 주세요.");
  }

  const row = {
    name,
    start_date: startDate,
    end_date: endDate,
    allowed_types: allowedTypes,
    min_distance_km: minDistanceKm,
    daily_max_km: dailyMaxKm,
    weekend_bonus_multiplier: weekendBonusMultiplier,
    is_active: isActive,
    updated_at: new Date().toISOString(),
  };

  const db = getDb();
  if (action === "update") {
    if (!id) return jsonError("수정할 시즌을 찾을 수 없습니다.");
    const { error } = await db.from("crew_seasons").update(row).eq("id", id);
    if (error) return jsonError(error.message, 500);
    return jsonOk({ seasonId: id });
  }

  const { data, error } = await db.from("crew_seasons").insert(row).select("id").single();
  if (error || !data) return jsonError(error?.message ?? "시즌 생성에 실패했습니다.", 500);
  return jsonOk({ seasonId: (data as { id: string }).id });
}
