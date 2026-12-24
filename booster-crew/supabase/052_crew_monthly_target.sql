-- =============================================================================
-- 052_crew_monthly_target.sql
-- 크루원(CrewOne) — 크루방 「마일리지」 탭 · 월간 마일리지 목표(한도) 자유 설정
--   1) crews.monthly_target_km NUMERIC(12,1) NULL
--      · NULL      : 자동 스케일업(기존 monthlyKmTarget — 100→300→500→1000→2000→5000→10000…)
--      · 10~100000 : 크루장·운영진·플랫폼 총관리자가 직접 설정한 월간 목표(km)
--      · 크루원 합산 실제 마일리지(crew_mileage_logs.distance_km 100% 기준 · member_id 기준 집계)는 그대로 유지
--   2) 저장 API: POST /api/crew/monthly-target (비로그인 401 · 일반 크루원/타 크루 403)
--   3) 재실행 안전(idempotent) · 기존 행 변경 없음(모두 NULL = 기존 자동 목표 그대로)
-- =============================================================================

ALTER TABLE public.crews
  ADD COLUMN IF NOT EXISTS monthly_target_km NUMERIC(12, 1);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'crews_monthly_target_km_range'
  ) THEN
    ALTER TABLE public.crews
      ADD CONSTRAINT crews_monthly_target_km_range
      CHECK (monthly_target_km IS NULL OR (monthly_target_km >= 10 AND monthly_target_km <= 100000));
  END IF;
END $$;

COMMENT ON COLUMN public.crews.monthly_target_km IS
  '크루 월간 마일리지 목표(한도) km — NULL = 자동 스케일업(monthlyKmTarget), 10~100000 자유 설정 (크루방 마일리지 탭)';

NOTIFY pgrst, 'reload schema';
