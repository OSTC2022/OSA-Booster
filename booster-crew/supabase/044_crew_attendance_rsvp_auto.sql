-- =============================================================================
-- 044_crew_attendance_rsvp_auto.sql
-- 크루원(CrewOne) — 정기런 참여(RSVP) → 자동 출석 인정 · 운영진 출석 취소(결석 처리)
--
--   1) crew_attendance_records.source : 'manual'(크루장·운영진 인정/취소) | 'rsvp'(정기런 참여 신청 자동 인정)
--   2) status = 'absent' : 운영진이 '출석 취소'한 기록 — 참여 신청이 남아 있어도 자동으로 다시 살아나지 않는다
--      (재참여를 눌러도 행이 이미 있으므로 자동 인정이 다시 만들지 않음 · 운영진이 '출석 복구'하면 'attended' + manual)
--   3) 기존 참여 신청 백필 — 과거·오늘(is_regular_run, 노출, KST 오늘까지) 정기런에 이미 참여를 눌러 둔
--      크루원은 자동 출석으로 채운다. 이미 출석/결석 기록이 있는 (일정, 회원) 은 건드리지 않는다.
--   · RLS 전면 차단 유지(앱 서버 service role 만 접근) · 재실행 안전(idempotent)
-- =============================================================================

ALTER TABLE public.crew_attendance_records
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'crew_attendance_records_source_check'
  ) THEN
    ALTER TABLE public.crew_attendance_records
      ADD CONSTRAINT crew_attendance_records_source_check CHECK (source IN ('manual', 'rsvp'));
  END IF;
END $$;

COMMENT ON COLUMN public.crew_attendance_records.source IS
  'attendance origin — manual(크루장·운영진 출석 인정/취소) | rsvp(정기런 참여 신청 자동 출석 인정)';
COMMENT ON COLUMN public.crew_attendance_records.status IS
  'attended(출석 인정) | absent(운영진 출석 취소 — 참여 신청이 있어도 자동으로 다시 살아나지 않음)';

-- 기존 참여 신청(과거·오늘 정기런) 자동 출석 백필 ----------------------------------
INSERT INTO public.crew_attendance_records
  (crew_id, schedule_id, member_id, status, attended_date, source, approved_by, approved_at, created_at)
SELECT
  s.crew_id,
  s.day_id,
  s.member_id,
  'attended',
  d.schedule_date::date,
  'rsvp',
  NULL,
  now(),
  now()
FROM public.crew_training_signups s
JOIN public.crew_training_days d ON d.id = s.day_id
WHERE d.is_regular_run = TRUE
  AND d.is_hidden = FALSE
  AND d.schedule_date <= (now() AT TIME ZONE 'Asia/Seoul')::date
ON CONFLICT (schedule_id, member_id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
