-- =============================================================================
-- 032_pb_details.sql
-- 대표 PB 카드 3D 플립 — PB 종목별 달성 대회명·달성 일시(선택) 저장
--   · crew_members.pb_details JSONB NOT NULL DEFAULT '{}'::jsonb
--   · 구조: {"5k":{"race":"...","date":"YYYY-MM-DD"}, "10k":{...}, "half":{...}, "full":{...}}
--   · 대회명·날짜 모두 비어 있으면 해당 종목은 저장하지 않음 (서버 정규화)
--   · 재실행 안전(idempotent)
-- =============================================================================

ALTER TABLE public.crew_members
  ADD COLUMN IF NOT EXISTS pb_details JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.crew_members.pb_details IS
  'PB 달성 대회 정보 {"5k":{"race":"대회명","date":"YYYY-MM-DD"}, ...} — 홈 MY CARD·공개 프로필의 대표 PB 카드 3D 플립 뒷면에 표시';

NOTIFY pgrst, 'reload schema';
