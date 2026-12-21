-- =============================================================================
-- 028_crew_challenge_events_adjustments.sql
-- 크루허브 챌린지 업그레이드
--   1) crew_teams.description — 팀 상세 모달의 팀 설명
--   2) crew_challenge_events — 깜짝 이벤트 / 깜짝 선물 (챌린지 상단 배너, 등록·수정·종료)
--   3) crew_challenge_adjustments — 핸디캡(+km) / 패널티(-km) 보정 (개인 또는 팀 대상, 이력·취소)
--   · 재실행 안전(idempotent) · RLS ON + 정책 없음 + anon/authenticated REVOKE (서버 service role 전용)
-- =============================================================================

ALTER TABLE public.crew_teams ADD COLUMN IF NOT EXISTS description TEXT;

COMMENT ON COLUMN public.crew_teams.description IS '팀 상세 설명 — 챌린지 팀 상세 카드 모달·팀명 수정에서 편집';

CREATE TABLE IF NOT EXISTS public.crew_challenge_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES public.crew_challenges(id) ON DELETE CASCADE,
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  /** event = 깜짝 이벤트, gift = 깜짝 선물 */
  kind TEXT NOT NULL DEFAULT 'event' CHECK (kind IN ('event', 'gift')),
  title TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  ended_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS crew_challenge_events_challenge_idx
  ON public.crew_challenge_events (challenge_id, is_active, created_at DESC);

CREATE TABLE IF NOT EXISTS public.crew_challenge_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES public.crew_challenges(id) ON DELETE CASCADE,
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('member', 'team')),
  member_id UUID REFERENCES public.crew_members(id) ON DELETE CASCADE,
  team_id UUID REFERENCES public.crew_teams(id) ON DELETE CASCADE,
  /** 양수 = 핸디캡(+km), 음수 = 패널티(-km) */
  km NUMERIC(8, 2) NOT NULL CHECK (km <> 0),
  reason TEXT,
  created_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  revoked_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_challenge_adjustments_target_chk CHECK (
    (target_type = 'member' AND member_id IS NOT NULL AND team_id IS NULL) OR
    (target_type = 'team' AND team_id IS NOT NULL AND member_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS crew_challenge_adjustments_challenge_idx
  ON public.crew_challenge_adjustments (challenge_id, revoked_at, created_at DESC);

ALTER TABLE public.crew_challenge_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_challenge_adjustments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.crew_challenge_events FROM anon, authenticated;
REVOKE ALL ON public.crew_challenge_adjustments FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';
