-- =============================================================================
-- 026_crew_challenges.sql
-- 크루허브: 크루방 내부 마일리지 챌린지 (개인전 / 팀전)
--   · 크루장·운영진(crew_role owner/manager)이 제목·방식·기간·목표 거리·인정 최소 거리·인정 종목(전체/실외)·
--     보상·안내 문구를 정해 [챌린지 시작] / [종료]
--   · 집계는 기존 crew_mileage_logs(mileage_counted = true)의 챌린지 기간·룰에 맞는 기록을 실시간 자동 집계
--   · 재실행 안전(idempotent) · RLS ON + 정책 없음 + anon/authenticated REVOKE (서버 service role 전용)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.crew_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  /** individual = 개인전, team = 팀전(크루 내부 팀 crew_teams / crew_members.team_id 사용) */
  mode TEXT NOT NULL DEFAULT 'individual' CHECK (mode IN ('individual', 'team')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  /** 개인전 = 1인 목표 거리, 팀전 = 팀 목표 거리 */
  target_km NUMERIC(10, 2) NOT NULL DEFAULT 100 CHECK (target_km > 0),
  /** 인정 최소 거리(km) — 이 거리 미만의 단일 기록은 집계에서 제외 */
  min_distance_km NUMERIC(6, 2) NOT NULL DEFAULT 1 CHECK (min_distance_km >= 0),
  /** all = 전체(야외·트레드밀·트레일·트랙), outdoor = 실외만(트레드밀 제외) */
  activity_scope TEXT NOT NULL DEFAULT 'all' CHECK (activity_scope IN ('all', 'outdoor')),
  /** 보상·안내 문구 */
  reward_text TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  created_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  ended_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_challenges_period_chk CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS crew_challenges_crew_status_idx
  ON public.crew_challenges (crew_id, status, created_at DESC);

-- 한 크루에서는 진행 중(active) 챌린지를 1개만 유지한다.
CREATE UNIQUE INDEX IF NOT EXISTS crew_challenges_one_active_uidx
  ON public.crew_challenges (crew_id)
  WHERE status = 'active';

COMMENT ON TABLE public.crew_challenges IS
  '크루방 내부 마일리지 챌린지(개인전·팀전) — 크루장·운영진만 생성/수정/종료, 집계는 crew_mileage_logs 실시간 계산';

-- RLS: 서버(service role)만 접근
ALTER TABLE public.crew_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_challenges FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';
