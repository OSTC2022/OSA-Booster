-- =============================================================================
-- 043_coros_connections.sql
-- 크루원(CrewOne) — 코로스(COROS Open API) 자동 연동 테이블 + 기록 source 확장
--
--   1) crew_coros_connections : 회원(crew_members.id) 1명당 1개 코로스 계정 연결
--        · coros_open_id — COROS OAuth 토큰 응답의 openId (웹훅 openId 매칭 키)
--        · access_token · refresh_token · expires_at(30일) · scope · connected_at · last_synced_at
--        · RLS 전면 차단 + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   2) crew_mileage_logs
--        · source CHECK 에 'coros' 추가
--        · verification_status CHECK 에 'coros_verified' 추가
--        · 중복 방지 UNIQUE (source, external_id) — 041 에서 생성한 인덱스를 그대로 사용
--          (코로스는 external_id = labelId)
--   · 재실행 안전(idempotent)
-- =============================================================================

-- 1) 코로스 연결 -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crew_coros_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  coros_open_id TEXT NOT NULL,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  expires_at TIMESTAMPTZ,
  scope TEXT,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_synced_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_coros_connections_member_id_key UNIQUE (member_id),
  CONSTRAINT crew_coros_connections_coros_open_id_key UNIQUE (coros_open_id)
);

CREATE INDEX IF NOT EXISTS crew_coros_connections_coros_open_id_idx
  ON public.crew_coros_connections (coros_open_id);

ALTER TABLE public.crew_coros_connections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_coros_connections FROM anon, authenticated;

COMMENT ON TABLE public.crew_coros_connections
  IS '코로스(COROS Open API) 자동 연동 — 회원당 1개 계정. RLS 전면 차단(서버 service role 전용)';
COMMENT ON COLUMN public.crew_coros_connections.coros_open_id
  IS 'COROS OAuth 토큰 응답의 openId — 웹훅 sportDataList[].openId 로 연결 회원을 찾는 키';
COMMENT ON COLUMN public.crew_coros_connections.access_token
  IS 'COROS OAuth accessToken (기본 유효 30일, refresh-token 으로 연장)';
COMMENT ON COLUMN public.crew_coros_connections.last_synced_at
  IS '마지막으로 코로스 워크아웃 웹훅을 crew_mileage_logs 에 적재한 시각';

-- 2) crew_mileage_logs — source/verification 확장 ---------------------------------
ALTER TABLE public.crew_mileage_logs DROP CONSTRAINT IF EXISTS crew_mileage_logs_source_check;
ALTER TABLE public.crew_mileage_logs
  ADD CONSTRAINT crew_mileage_logs_source_check
  CHECK (source IN ('garmin', 'manual', 'suunto', 'coros'));

ALTER TABLE public.crew_mileage_logs DROP CONSTRAINT IF EXISTS crew_mileage_logs_verification_status_check;
ALTER TABLE public.crew_mileage_logs
  ADD CONSTRAINT crew_mileage_logs_verification_status_check
  CHECK (verification_status IN ('garmin_verified', 'manual', 'suunto_verified', 'coros_verified'));

COMMENT ON COLUMN public.crew_mileage_logs.external_id
  IS '외부 연동 기록의 고유 id — 순토는 workoutKey, 코로스는 labelId (source 와 함께 UNIQUE)';

NOTIFY pgrst, 'reload schema';
