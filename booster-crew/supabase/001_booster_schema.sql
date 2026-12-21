-- =============================================================================
-- 부스터 러닝크루(BooSter Running Crew) 마일리지 챌린지 & 팀전 — booster_* 스키마
-- =============================================================================
-- · 원스텝(onesteptc.com) DB(canter official) 안에 만들되, 원스텝 테이블
--   (members / mileage_logs / running_league_* / garmin_connections 등)과는
--   FK·트리거·뷰 어느 것도 공유하지 않는 완전히 독립된 booster_* 테이블만 만든다.
-- · Supabase SQL Editor에서 실행 (재실행 안전 / idempotent)
-- · RLS: 모든 booster_* 테이블은 RLS ON + 정책 없음 → anon/authenticated 직접 접근 불가.
--   앱 서버(service role)만 읽고 쓴다. (onesteptc 로그인 회원도 손댈 수 없음)
-- =============================================================================

-- ─────────────────────────────────────────────────────────────
-- 1. 챌린지 (기간·목표·부스터 크루 룰)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.booster_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  team_target_km NUMERIC(10, 2) NOT NULL DEFAULT 200,
  allowed_types TEXT[] NOT NULL DEFAULT ARRAY['OUTDOOR_RUN', 'TREADMILL_RUN', 'TRAIL_RUN', 'TRACK_RUN']::TEXT[],
  min_distance_km NUMERIC(6, 2) NOT NULL DEFAULT 1,
  daily_max_km NUMERIC(6, 2) NOT NULL DEFAULT 20,
  weekend_bonus_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.2,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────────────────────────
-- 2. 팀
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.booster_teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#ff6a2a',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT booster_teams_name_key UNIQUE (name)
);

-- ─────────────────────────────────────────────────────────────
-- 3. 크루원 (간편 가입/로그인: 이름 + 전화번호)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.booster_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  team_id UUID REFERENCES public.booster_teams(id) ON DELETE SET NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
  session_token TEXT,
  garmin_link_token TEXT NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', ''),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT booster_members_name_phone_key UNIQUE (name, phone)
);

CREATE UNIQUE INDEX IF NOT EXISTS booster_members_session_token_idx
  ON public.booster_members (session_token)
  WHERE session_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS booster_members_team_id_idx
  ON public.booster_members (team_id);

-- ─────────────────────────────────────────────────────────────
-- 4. 부스터 크루 가민 연결 (원스텝 garmin_connections 와 별개 테이블)
--    같은 garmin_user_id 가 양쪽 테이블에 각각 존재할 수 있다 (양쪽 연동).
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.booster_garmin_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.booster_members(id) ON DELETE CASCADE,
  garmin_user_id TEXT NOT NULL,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  token_expires_at TIMESTAMPTZ NOT NULL,
  refresh_token_expires_at TIMESTAMPTZ,
  permissions TEXT[] NOT NULL DEFAULT '{}',
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT booster_garmin_connections_member_id_key UNIQUE (member_id),
  CONSTRAINT booster_garmin_connections_garmin_user_id_key UNIQUE (garmin_user_id)
);

CREATE INDEX IF NOT EXISTS booster_garmin_connections_garmin_user_id_idx
  ON public.booster_garmin_connections (garmin_user_id);

-- ─────────────────────────────────────────────────────────────
-- 5. 부스터 크루 마일리지 기록 (가민 자동 / 직접 입력)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.booster_mileage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.booster_members(id) ON DELETE CASCADE,
  challenge_id UUID REFERENCES public.booster_challenges(id) ON DELETE SET NULL,
  activity_date DATE NOT NULL,
  distance_km NUMERIC(8, 2) NOT NULL,
  credited_km NUMERIC(8, 2) NOT NULL DEFAULT 0,
  duration_seconds INTEGER,
  activity_type TEXT NOT NULL DEFAULT 'OUTDOOR_RUN',
  raw_activity_type TEXT,
  memo TEXT,
  source TEXT NOT NULL CHECK (source IN ('garmin', 'manual')),
  garmin_summary_id TEXT,
  verification_status TEXT NOT NULL DEFAULT 'manual' CHECK (verification_status IN ('garmin_verified', 'manual')),
  rule_note TEXT,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 같은 가민 활동(summaryId)은 한 번만 적재 (웹훅 재전송·수동 수정 푸시 중복 방지)
CREATE UNIQUE INDEX IF NOT EXISTS booster_mileage_logs_garmin_summary_uidx
  ON public.booster_mileage_logs (garmin_summary_id)
  WHERE garmin_summary_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS booster_mileage_logs_member_date_idx
  ON public.booster_mileage_logs (member_id, activity_date);

CREATE INDEX IF NOT EXISTS booster_mileage_logs_challenge_idx
  ON public.booster_mileage_logs (challenge_id);

CREATE INDEX IF NOT EXISTS booster_mileage_logs_created_at_idx
  ON public.booster_mileage_logs (created_at DESC);

-- ─────────────────────────────────────────────────────────────
-- 6. RLS — 전면 차단 (service role 만 접근)
-- ─────────────────────────────────────────────────────────────
ALTER TABLE public.booster_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booster_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booster_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booster_garmin_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booster_mileage_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.booster_challenges FROM anon, authenticated;
REVOKE ALL ON public.booster_teams FROM anon, authenticated;
REVOKE ALL ON public.booster_members FROM anon, authenticated;
REVOKE ALL ON public.booster_garmin_connections FROM anon, authenticated;
REVOKE ALL ON public.booster_mileage_logs FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';
