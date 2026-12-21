-- =============================================================================
-- 029_challenge_daily_cap_and_event_unlock.sql
-- 챌린지 룰 확장
--   1) crew_challenges.daily_max_km — 하루 개인 최대 인정 거리(km, NULL = 무제한)
--      · KST 날짜별 회원 1명의 인정 거리 합계에 상한 적용 (예: 10km → 100km를 뛰어도 10km만 인정)
--   2) crew_challenge_events.event_date / unlock_daily_limit — 특정 날짜 일일 상한 해제 이벤트
--      · 해당 날짜에 활성 이벤트(unlock_daily_limit = true)가 있으면 그날은 daily_max_km 상한을 풀고 전부 인정
--   · 재실행 안전(idempotent)
-- =============================================================================

ALTER TABLE public.crew_challenges
  ADD COLUMN IF NOT EXISTS daily_max_km NUMERIC(8, 2) CHECK (daily_max_km IS NULL OR daily_max_km > 0);

COMMENT ON COLUMN public.crew_challenges.daily_max_km IS
  '하루 개인 최대 인정 거리(km). NULL = 무제한. KST 날짜별 회원 합계에 적용 (상한 해제 이벤트 날짜 제외)';

ALTER TABLE public.crew_challenge_events
  ADD COLUMN IF NOT EXISTS event_date DATE;

ALTER TABLE public.crew_challenge_events
  ADD COLUMN IF NOT EXISTS unlock_daily_limit BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.crew_challenge_events.event_date IS '깜짝 이벤트 대상 날짜(선택)';
COMMENT ON COLUMN public.crew_challenge_events.unlock_daily_limit IS 'TRUE = event_date 당일 하루 개인 최대 인정 거리(daily_max_km) 제한 해제';

CREATE INDEX IF NOT EXISTS crew_challenge_events_date_idx
  ON public.crew_challenge_events (challenge_id, event_date) WHERE is_active = true;

NOTIFY pgrst, 'reload schema';
