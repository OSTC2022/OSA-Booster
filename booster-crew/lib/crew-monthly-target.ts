/**
 * 크루 월간 마일리지 목표(한도) — 클라이언트·서버 공용 순수 로직
 *  · crews.monthly_target_km (NULL = 자동 스케일업) · 052 migration
 *  · 저장 API: POST /api/crew/monthly-target · 크루방 「마일리지」 탭에서 크루장·운영진이 자유롭게 설정
 *  · 실제 마일리지 집계는 crew_mileage_logs.distance_km 100% 기준 그대로 유지한다
 */

export const MONTHLY_KM_MILESTONES = [100, 300, 500, 1000, 2000, 5000, 10000] as const;

/** 크루 월간 마일리지 목표(한도) 자유 설정 범위 — km */
export const CREW_MONTHLY_TARGET_MIN_KM = 10;
export const CREW_MONTHLY_TARGET_MAX_KM = 100000;
/** 월간 목표 빠른 선택 프리셋 (km) */
export const CREW_MONTHLY_TARGET_PRESETS = [300, 500, 1000, 2000, 3000, 5000] as const;

/** 저장된 월간 목표(crews.monthly_target_km)를 유효한 값으로 해석 — 없거나 범위 밖이면 null(자동) */
export function parseStoredMonthlyTargetKm(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < CREW_MONTHLY_TARGET_MIN_KM || n > CREW_MONTHLY_TARGET_MAX_KM) return null;
  return Math.round(n * 10) / 10;
}

/** 이번 달 누적 마일리지에 맞는 목표 구간 — 다음 마일스톤으로 자동 스케일업 */
export function monthlyKmTarget(km: number): number {
  const value = Math.max(0, km);
  for (const m of MONTHLY_KM_MILESTONES) {
    if (value <= m) return m;
  }
  return Math.ceil(value / 5000) * 5000;
}

/** 크루 월간 목표 — 직접 설정값 우선, 없으면 자동 스케일업 */
export function resolveCrewMonthlyTargetKm(monthlyKm: number, storedRaw?: unknown): number {
  return parseStoredMonthlyTargetKm(storedRaw) ?? monthlyKmTarget(monthlyKm);
}

/** 목표 달성률(%) — 0~100으로 자르지 않은 실제 퍼센트(카드 게이지용 100% 클램프는 호출부에서) */
export function monthlyTargetPct(km: number, targetKm: number): number {
  if (!(targetKm > 0)) return 0;
  return Math.round((km / targetKm) * 1000) / 10;
}
