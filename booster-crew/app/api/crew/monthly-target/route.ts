import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin, isPlatformAdmin, resolveManagedCrew } from "@/lib/auth";
import {
  CREW_MONTHLY_TARGET_MAX_KM,
  CREW_MONTHLY_TARGET_MIN_KM,
  parseStoredMonthlyTargetKm,
} from "@/lib/crew-directory";
import { invalidateTtlCache } from "@/lib/server-cache";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 크루 월간 마일리지 목표(한도) 저장 — 크루장·운영진·플랫폼 총관리자
 *  · 요청: { crewId, monthlyTargetKm } → crews.monthly_target_km
 *  · 10 ~ 100,000km 자유 설정 (소수 1자리 반올림)
 *  · 권한: 비로그인 401 · 일반 크루원/타 크루 403 · 해당 크루 크루장·운영진·플랫폼 총관리자 200
 *  · 실제 마일리지 집계(crew_mileage_logs.distance_km 100%)는 그대로 유지된다
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;

  const body = await readJsonBody(request);
  const crewId = str(body.crewId);
  if (!crewId) return jsonError("크루 정보를 찾을 수 없습니다.", 400);

  const managed = await resolveManagedCrew(auth.session, crewId);
  if (!managed) return jsonError("이 크루의 크루원만 월간 목표를 바꿀 수 있습니다.", 403);
  const { member, crew, membership, viaPlatformAdmin } = managed;
  // 가입 승인 대기·거절 상태의 소속은 관리 권한이 없다 (플랫폼 총관리자는 예외)
  if (!viaPlatformAdmin && membership && (membership.joinStatus ?? "approved") !== "approved") {
    return jsonError("승인된 크루원만 월간 목표를 바꿀 수 있습니다.", 403);
  }
  if (!(isCrewAdmin(member) || isPlatformAdmin(member))) {
    return jsonError("크루장·운영진만 월간 목표를 바꿀 수 있습니다.", 403);
  }

  const raw = body.monthlyTargetKm;
  const value = typeof raw === "number" ? raw : Number(str(raw));
  if (!Number.isFinite(value)) return jsonError("목표 km를 숫자로 입력해 주세요.", 400);
  if (value < CREW_MONTHLY_TARGET_MIN_KM || value > CREW_MONTHLY_TARGET_MAX_KM) {
    return jsonError(
      `월간 목표는 ${CREW_MONTHLY_TARGET_MIN_KM} ~ ${CREW_MONTHLY_TARGET_MAX_KM.toLocaleString("ko-KR")}km 사이로 입력해 주세요.`,
      400,
    );
  }
  const monthlyTargetKm = Math.round(value * 10) / 10;

  const db = getDb();
  const { data: updated, error } = await db
    .from("crews")
    .update({ monthly_target_km: monthlyTargetKm, updated_at: new Date().toISOString() })
    .eq("id", crew.id)
    .select("id, monthly_target_km")
    .maybeSingle();
  if (error) {
    console.error("[crew/monthly-target] update", error.message);
    return jsonError("월간 목표를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }
  const stored = parseStoredMonthlyTargetKm((updated as { monthly_target_km?: unknown } | null)?.monthly_target_km) ?? monthlyTargetKm;

  // 홈 MY CREW · 광장 크루 탐색 · 크루방 히어로 · 크루 관리 미리보기가 같은 최신 crews 값을 즉시 다시 읽도록 캐시 무효화
  invalidateTtlCache("crew-directory");
  revalidatePath("/", "layout");
  revalidatePath("/home");
  revalidatePath("/lounge");
  revalidatePath("/crew");
  revalidatePath(`/crews/${crew.id}`);
  revalidatePath(`/crews/${crew.id}/room`);
  return jsonOk({
    crewId: crew.id,
    monthlyTargetKm: stored,
  });
}
