-- 크루허브 v8: 가민 마일리지 집계 기준(연동 설정 일시 이후만) vs 훈련 분석용 과거 데이터 분리
-- mileage_counted=true 인 기록만 크루 마일리지·이번 달/오늘/시즌 누적·랭킹에 합산한다.
-- 가민 연동(crew_garmin_connections.connected_at) 이전 활동은 false 로 저장해 훈련 추천(VDOT) 분석에만 활용한다.
ALTER TABLE public.crew_mileage_logs
  ADD COLUMN IF NOT EXISTS mileage_counted BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN public.crew_mileage_logs.mileage_counted IS
  '크루 마일리지/랭킹 집계 포함 여부. 가민 활동은 crew_garmin_connections.connected_at 이후 활동만 true';

-- 기존 가민 기록 중 연동 시점(한국 날짜 기준) 이전 활동은 마일리지 미반영으로 백필
UPDATE public.crew_mileage_logs l
SET mileage_counted = false
FROM public.crew_garmin_connections c
WHERE l.member_id = c.member_id
  AND l.source = 'garmin'
  AND l.activity_date < ((c.connected_at AT TIME ZONE 'Asia/Seoul')::date);

-- 기존 수동 입력 기록은 항상 집계 포함
UPDATE public.crew_mileage_logs
SET mileage_counted = true
WHERE source = 'manual';

CREATE INDEX IF NOT EXISTS crew_mileage_logs_counted_idx
  ON public.crew_mileage_logs (crew_id, activity_date)
  WHERE mileage_counted = true;

NOTIFY pgrst, 'reload schema';
