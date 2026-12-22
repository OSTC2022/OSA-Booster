-- =============================================================================
-- 041_suunto_connections.sql
-- 크루원(CrewOne) — 순토(Suunto Cloud API) 자동 연동 테이블 + 기록 source 확장
--
--   1) crew_suunto_connections : 회원(crew_members.id) 1명당 1개 순토 계정 연결
--        · suunto_username — Suunto OAuth JWT 의 custom claim `user` (웹훅 username 매칭 키)
--        · access_token (JWT) · refresh_token · expires_at · connected_at · last_synced_at
--        · RLS 전면 차단 + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   2) crew_mileage_logs
--        · source CHECK 에 'suunto' 추가
--        · verification_status CHECK 에 'suunto_verified' 추가
--        · external_id TEXT 추가 — 순토 workoutKey (중복 적재 방지: source='suunto' + external_id=workoutKey)
--        · UNIQUE (source, external_id) WHERE external_id IS NOT NULL
--   · 재실행 안전(idempotent)
-- =============================================================================

-- 1) 순토 연결 ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crew_suunto_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  suunto_username TEXT NOT NULL,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  expires_at TIMESTAMPTZ,
  scope TEXT,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_synced_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_suunto_connections_member_id_key UNIQUE (member_id),
  CONSTRAINT crew_suunto_connections_suunto_username_key UNIQUE (suunto_username)
);

CREATE INDEX IF NOT EXISTS crew_suunto_connections_suunto_username_idx
  ON public.crew_suunto_connections (suunto_username);

ALTER TABLE public.crew_suunto_connections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_suunto_connections FROM anon, authenticated;

COMMENT ON TABLE public.crew_suunto_connections
  IS '순토(Suunto Cloud API) 자동 연동 — 회원당 1개 계정. RLS 전면 차단(서버 service role 전용)';
COMMENT ON COLUMN public.crew_suunto_connections.suunto_username
  IS 'Suunto OAuth JWT custom claim `user` — 웹훅 username 으로 연결 회원을 찾는 키';
COMMENT ON COLUMN public.crew_suunto_connections.last_synced_at
  IS '마지막으로 순토 워크아웃 웹훅을 crew_mileage_logs 에 적재한 시각';

-- 2) crew_mileage_logs — source/verification 확장 + external_id -------------------
ALTER TABLE public.crew_mileage_logs
  ADD COLUMN IF NOT EXISTS external_id TEXT;

ALTER TABLE public.crew_mileage_logs DROP CONSTRAINT IF EXISTS crew_mileage_logs_source_check;
ALTER TABLE public.crew_mileage_logs
  ADD CONSTRAINT crew_mileage_logs_source_check
  CHECK (source IN ('garmin', 'manual', 'suunto'));

ALTER TABLE public.crew_mileage_logs DROP CONSTRAINT IF EXISTS crew_mileage_logs_verification_status_check;
ALTER TABLE public.crew_mileage_logs
  ADD CONSTRAINT crew_mileage_logs_verification_status_check
  CHECK (verification_status IN ('garmin_verified', 'manual', 'suunto_verified'));

-- 같은 순토 workoutKey 는 한 번만 적재 (웹훅 재전송 중복 방지)
CREATE UNIQUE INDEX IF NOT EXISTS crew_mileage_logs_source_external_uidx
  ON public.crew_mileage_logs (source, external_id) WHERE external_id IS NOT NULL;

COMMENT ON COLUMN public.crew_mileage_logs.external_id
  IS '외부 연동 기록의 고유 id — 순토는 workoutKey (source=suunto 와 함께 UNIQUE)';

NOTIFY pgrst, 'reload schema';
