-- =============================================================================
-- 053_crew_calendar_recurrence_regular_run.sql
-- 크루원(CrewOne) — 크루방 캘린더 · 반복 일정 + 정기런 체크
--   1) crew_events.recurrence TEXT NOT NULL DEFAULT 'none'
--      · 'none' | 'weekly'(매주) | 'biweekly'(격주) | 'monthly'(매월)
--      · 반복은 '원본 일정 1행'에 규칙을 저장하고, 서버가 달력 조회 시 해당 월의 날짜로 펼쳐서 보여 준다
--        (lib/crew-events.ts expandCrewEventRecurrence · 수정·삭제는 반복 전체에 적용)
--   2) crew_events.recurrence_until DATE NULL — 반복 종료일(포함, 선택 · NULL 이면 계속 반복)
--   3) crew_events.is_regular_run BOOLEAN NOT NULL DEFAULT false — '정기런' 체크박스(배지 표시)
--   4) 쓰기는 기존처럼 서버 API(/api/crew/events)에서 크루장·운영진·플랫폼 관리자만
--   · 재실행 안전(idempotent) · 기존 행 변경 없음(기본값 = 반복 안 함 · 정기런 아님)
-- =============================================================================

ALTER TABLE public.crew_events
  ADD COLUMN IF NOT EXISTS recurrence TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS recurrence_until DATE,
  ADD COLUMN IF NOT EXISTS is_regular_run BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'crew_events_recurrence_check'
  ) THEN
    ALTER TABLE public.crew_events
      ADD CONSTRAINT crew_events_recurrence_check
      CHECK (recurrence IN ('none', 'weekly', 'biweekly', 'monthly'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'crew_events_recurrence_until_check'
  ) THEN
    ALTER TABLE public.crew_events
      ADD CONSTRAINT crew_events_recurrence_until_check
      CHECK (recurrence_until IS NULL OR recurrence_until >= event_date);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS crew_events_crew_recurrence_idx
  ON public.crew_events (crew_id, recurrence)
  WHERE recurrence <> 'none';

COMMENT ON COLUMN public.crew_events.recurrence IS
  '반복 규칙 — none(반복 안 함) | weekly(매주) | biweekly(격주) | monthly(매월). 원본 1행을 달력 조회 시 펼친다';
COMMENT ON COLUMN public.crew_events.recurrence_until IS
  '반복 종료일(YYYY-MM-DD, 포함) — NULL 이면 계속 반복';
COMMENT ON COLUMN public.crew_events.is_regular_run IS
  '정기런 여부 — 일정 추가/수정 폼의 정기런 체크박스, 캘린더·공유 페이지에 정기런 배지로 표시';

NOTIFY pgrst, 'reload schema';
