-- =============================================================================
-- 015_join_approval.sql
-- 크루 코드 가입 승인제 + 내 가입 신청 목록
--   · crew_members.join_status ('pending' | 'approved' | 'rejected') — 기존 회원은 approved 백필
--   · crew_join_applications — 이미 다른 크루에 속한 로그인 회원이 다른 크루 코드로 추가 가입 신청한 기록
--       (크루장/운영진이 승인하면 해당 크루로 이동: crew_members.crew_id 갱신)
--   · RLS ON + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   · 재실행 안전 (idempotent)
-- =============================================================================

ALTER TABLE public.crew_members
  ADD COLUMN IF NOT EXISTS join_status TEXT NOT NULL DEFAULT 'approved';

ALTER TABLE public.crew_members DROP CONSTRAINT IF EXISTS crew_members_join_status_check;
ALTER TABLE public.crew_members
  ADD CONSTRAINT crew_members_join_status_check
  CHECK (join_status IN ('pending', 'approved', 'rejected'));

UPDATE public.crew_members
   SET join_status = 'approved'
 WHERE join_status IS NULL;

CREATE INDEX IF NOT EXISTS crew_members_join_status_idx
  ON public.crew_members (crew_id, join_status);

COMMENT ON COLUMN public.crew_members.join_status IS '가입 승인 상태 — pending(승인 대기) / approved(정식 크루원) / rejected(거절)';

CREATE TABLE IF NOT EXISTS public.crew_join_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  decided_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS crew_join_applications_crew_idx
  ON public.crew_join_applications (crew_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_join_applications_member_idx
  ON public.crew_join_applications (member_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS crew_join_applications_pending_uidx
  ON public.crew_join_applications (crew_id, member_id)
  WHERE status = 'pending';

ALTER TABLE public.crew_join_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_join_applications FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';
