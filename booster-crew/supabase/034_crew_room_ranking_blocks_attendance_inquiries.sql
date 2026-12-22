-- =============================================================================
-- 034_crew_room_ranking_blocks_attendance_inquiries.sql
-- 크루허브 크루방 고도화
--   1) crews.room_tab_order      : 크루방 상단 탭 순서 (운영진 저장, 기본은 월간 랭킹 첫 화면)
--   2) crew_member_blocks        : 조용한 회원 차단 (차단한 사람 화면에서만 상대 글·댓글 숨김)
--   3) crew_training_days.is_regular_run : 주간 훈련표 '정기런' 표시
--   4) crew_attendance_records   : 정기런 출석 인정 (크루장·운영진 승인 · 월별 집계)
--   5) crew_partner_inquiries    : /shop 입점·제휴 문의 접수
--   · RLS 전면 차단 + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   · 재실행 안전(idempotent)
-- =============================================================================

-- 1) 크루방 탭 순서 ------------------------------------------------------------
ALTER TABLE public.crews
  ADD COLUMN IF NOT EXISTS room_tab_order JSONB NOT NULL
  DEFAULT '["ranking","board","training","marathon","challenge","members"]'::jsonb;

-- 2) 조용한 회원 차단 ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crew_member_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  blocked_member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_member_blocks_pair_key UNIQUE (blocker_member_id, blocked_member_id),
  CONSTRAINT crew_member_blocks_not_self CHECK (blocker_member_id <> blocked_member_id)
);
CREATE INDEX IF NOT EXISTS crew_member_blocks_blocker_idx
  ON public.crew_member_blocks (blocker_member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_member_blocks_blocked_idx
  ON public.crew_member_blocks (blocked_member_id);

ALTER TABLE public.crew_member_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_member_blocks FROM anon, authenticated;

-- 3) 주간 훈련표 정기런 표시 ---------------------------------------------------
ALTER TABLE public.crew_training_days
  ADD COLUMN IF NOT EXISTS is_regular_run BOOLEAN NOT NULL DEFAULT FALSE;

-- 4) 정기런 출석 인정 ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crew_attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  schedule_id UUID NOT NULL REFERENCES public.crew_training_days(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'attended' CHECK (status IN ('attended', 'absent')),
  attended_date DATE NOT NULL,
  approved_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_attendance_records_unique UNIQUE (schedule_id, member_id)
);
CREATE INDEX IF NOT EXISTS crew_attendance_records_crew_date_idx
  ON public.crew_attendance_records (crew_id, attended_date, status);
CREATE INDEX IF NOT EXISTS crew_attendance_records_member_idx
  ON public.crew_attendance_records (member_id, attended_date);

ALTER TABLE public.crew_attendance_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_attendance_records FROM anon, authenticated;

-- 5) 상점 입점·제휴 문의 -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crew_partner_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_info TEXT NOT NULL,
  inquiry_type TEXT NOT NULL DEFAULT '입점',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'reviewing', 'done')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crew_partner_inquiries_status_idx
  ON public.crew_partner_inquiries (status, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_partner_inquiries_created_idx
  ON public.crew_partner_inquiries (created_at DESC);

ALTER TABLE public.crew_partner_inquiries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_partner_inquiries FROM anon, authenticated;

COMMENT ON COLUMN public.crews.room_tab_order IS '크루방 상단 탭 순서 JSON 배열 — ranking, board, training, marathon, challenge, members';
COMMENT ON TABLE public.crew_member_blocks IS '조용한 회원 차단 — blocker 화면에서만 blocked 회원의 글·댓글을 숨긴다';
COMMENT ON COLUMN public.crew_training_days.is_regular_run IS '주간 훈련표 정기런 여부 — 정기런 일정 카드에 🏃 정기런 배지·출석 인정 표시';
COMMENT ON TABLE public.crew_attendance_records IS '정기런 출석 인정 — (schedule_id, member_id) unique · 크루장·운영진 승인';
COMMENT ON TABLE public.crew_partner_inquiries IS '/shop 입점·제휴 문의 접수 — 관리자 콘솔에서 상태(접수/검토중/완료) 관리';

NOTIFY pgrst, 'reload schema';
