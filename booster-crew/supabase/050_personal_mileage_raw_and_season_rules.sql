-- =============================================================================
-- 050_personal_mileage_raw_and_season_rules.sql
-- 개인 마일리지(내 훈련 러닝 기록 · MY CARD 오늘/이번 달 · 누적 통계)는 항상 실제 원거리(distance_km) 100%.
-- 챌린지·대항전·시즌 점수(season_counted_km)에만 해당 시즌/크루가 "설정한 룰"을 제한적으로 적용한다.
--
--  · credited_km        : 개인 마일리지 인정 거리 = distance_km (어떤 룰도 적용하지 않는다)
--  · mileage_counted    : 모든 러닝 기록이 개인 마일리지에 포함된다 (false 로 잘리지 않는다)
--  · season_counted_km  : 대항전/시즌 점수 전용. 활성 시즌 + 참전 크루(entry)일 때만,
--                         그 시즌/크루가 설정한 룰(최소 거리·일일 상한·주말 배수)을 적용한 거리.
--                         시즌 밖이거나 미참전이거나 룰이 없으면 NULL(또는 룰 미달 0).
--  · crew_seasons 의 룰 컬럼은 NULL = 미설정(최소 거리 없음 · 일일 상한 없음 · 주말 배수 1.0).
--  · 재실행 안전(idempotent)
-- =============================================================================

ALTER TABLE public.crew_mileage_logs
  ADD COLUMN IF NOT EXISTS season_counted_km NUMERIC(8, 2);

COMMENT ON COLUMN public.crew_mileage_logs.season_counted_km IS
  '대항전/시즌 점수 전용 — 활성 시즌에 참전한 크루가 설정한 룰(최소 거리·일일 상한·주말 배수)을 적용한 거리. 시즌 밖이거나 미참전이면 NULL';

ALTER TABLE public.crew_seasons ALTER COLUMN min_distance_km DROP NOT NULL;
ALTER TABLE public.crew_seasons ALTER COLUMN min_distance_km DROP DEFAULT;
ALTER TABLE public.crew_seasons ALTER COLUMN daily_max_km DROP NOT NULL;
ALTER TABLE public.crew_seasons ALTER COLUMN daily_max_km DROP DEFAULT;
ALTER TABLE public.crew_seasons ALTER COLUMN weekend_bonus_multiplier DROP NOT NULL;
ALTER TABLE public.crew_seasons ALTER COLUMN weekend_bonus_multiplier DROP DEFAULT;

COMMENT ON COLUMN public.crew_seasons.min_distance_km IS
  'NULL = 최소 거리 제한 없음(0). 크루 참전 override(crew_season_entries)가 있으면 그 값 우선';
COMMENT ON COLUMN public.crew_seasons.daily_max_km IS
  'NULL = 일일 상한 없음(무제한). 크루 참전 override 가 있으면 그 값 우선';
COMMENT ON COLUMN public.crew_seasons.weekend_bonus_multiplier IS
  'NULL = 주말 배수 없음(1.0). 크루 참전 override 가 있으면 그 값 우선';

-- 아직 시작 전이고 시즌 기록이 없는 시즌에 자동으로 채워졌던 기본값(1km · 20km · 1.2배)은
-- 사용자가 명시적으로 설정한 룰이 아니므로 미설정(NULL)으로 되돌린다.
UPDATE public.crew_seasons s
SET min_distance_km = NULL,
    daily_max_km = NULL,
    weekend_bonus_multiplier = NULL,
    updated_at = now()
WHERE s.status = 'scheduled'
  AND NOT EXISTS (SELECT 1 FROM public.crew_mileage_logs l WHERE l.season_id = s.id);

-- 기존 기록 재계산 — 개인 마일리지 = 실제 원거리 100% (원본 distance_km 는 절대 건드리지 않는다)
UPDATE public.crew_mileage_logs
SET credited_km = distance_km,
    mileage_counted = TRUE,
    rule_note = NULL,
    updated_at = now()
WHERE credited_km <> distance_km
   OR mileage_counted = FALSE
   OR rule_note IS NOT NULL;

NOTIFY pgrst, 'reload schema';
