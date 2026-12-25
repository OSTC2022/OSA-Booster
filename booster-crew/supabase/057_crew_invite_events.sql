-- =============================================================================
-- 057_crew_invite_events.sql
-- 크루원(CrewOne) — 초대 링크(?from=<slug>) 유입·가입 추적
--
--   1) crew_invite_events : 초대 링크 이벤트 로그
--      · event_type 'visit'  — 링크로 들어온 방문 (POST /api/track/invite, 세션당 1회 · 봇/중복 제외)
--      · event_type 'signup' — 그 링크(첫 유입 쿠키 crewone_from)를 거쳐 가입한 회원 (member_id 필수)
--      · slug   : 소문자·숫자·밑줄·하이픈 1~40자 (?from= 정제 규칙과 동일)
--      · path   : 방문한 화면 경로(예: /, /login) — 방문에만 기록, 개인정보 없음(IP·UA 미저장)
--   2) crew_members.signup_source TEXT NULL
--      — 가입 시 첫 유입 슬러그를 한 컬럼에도 남겨 둔다(기존 회원은 그대로 NULL, 기본값 없음)
--   3) crew_invite_stats() — /admin 초대 링크 유입 현황 집계(슬러그별 방문수·가입수·최근 방문 시각)
--   4) RLS: 전면 차단(정책 없음) + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   5) 재실행 안전(idempotent) · 기존 테이블/데이터 변경 없음(새 테이블 + nullable 컬럼 추가만)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.crew_invite_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL,
  event_type TEXT NOT NULL,
  member_id UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_invite_events_event_type_check CHECK (event_type IN ('visit', 'signup')),
  CONSTRAINT crew_invite_events_slug_format_check CHECK (slug ~ '^[a-z0-9_-]{1,40}$'),
  CONSTRAINT crew_invite_events_signup_member_check CHECK (event_type <> 'signup' OR member_id IS NOT NULL),
  CONSTRAINT crew_invite_events_path_len_check CHECK (path IS NULL OR char_length(path) <= 200)
);

CREATE INDEX IF NOT EXISTS crew_invite_events_slug_type_idx
  ON public.crew_invite_events (slug, event_type);
CREATE INDEX IF NOT EXISTS crew_invite_events_created_at_idx
  ON public.crew_invite_events (created_at DESC);
CREATE INDEX IF NOT EXISTS crew_invite_events_member_idx
  ON public.crew_invite_events (member_id)
  WHERE member_id IS NOT NULL;

ALTER TABLE public.crew_invite_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_invite_events FROM anon, authenticated;

COMMENT ON TABLE public.crew_invite_events IS
  '초대 링크(?from=<slug>) 유입·가입 이벤트 — 방문(visit)·가입(signup). 조회·쓰기는 서버 API(service role)만';
COMMENT ON COLUMN public.crew_invite_events.slug IS
  '초대 링크 슬러그 — 소문자·숫자·밑줄·하이픈 1~40자 (?from= 정제 규칙)';
COMMENT ON COLUMN public.crew_invite_events.event_type IS
  'visit = 링크 방문 / signup = 링크를 거쳐 가입(member_id 필수)';
COMMENT ON COLUMN public.crew_invite_events.member_id IS
  'signup 이벤트의 가입 회원 — 방문(visit)은 NULL';
COMMENT ON COLUMN public.crew_invite_events.path IS
  '방문한 화면 경로(예: /, /login) — IP·UA 등 개인정보는 저장하지 않는다';

-- 가입 시 첫 유입 슬러그를 회원 행에도 남긴다(선택 컬럼 · 기존 회원 NULL 유지)
ALTER TABLE public.crew_members
  ADD COLUMN IF NOT EXISTS signup_source TEXT;

COMMENT ON COLUMN public.crew_members.signup_source IS
  '회원가입 시 첫 유입 초대 링크 슬러그(crewone_from 쿠키) — 없으면 NULL';

-- /admin 초대 링크 유입 집계 — 슬러그별 방문수·가입수·최근 방문 시각
CREATE OR REPLACE FUNCTION public.crew_invite_stats()
RETURNS TABLE (
  slug TEXT,
  visits BIGINT,
  signups BIGINT,
  last_visit_at TIMESTAMPTZ,
  first_visit_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    e.slug,
    COUNT(*) FILTER (WHERE e.event_type = 'visit')::bigint AS visits,
    COUNT(*) FILTER (WHERE e.event_type = 'signup')::bigint AS signups,
    MAX(e.created_at) FILTER (WHERE e.event_type = 'visit') AS last_visit_at,
    MIN(e.created_at) AS first_visit_at
  FROM public.crew_invite_events e
  GROUP BY e.slug
  ORDER BY visits DESC, signups DESC, e.slug ASC;
$$;

REVOKE ALL ON FUNCTION public.crew_invite_stats() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.crew_invite_stats() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_invite_stats() TO service_role;

COMMENT ON FUNCTION public.crew_invite_stats() IS
  '/admin 초대 링크 유입 현황 — 슬러그별 방문수·가입수·최근 방문 시각(service role 전용)';

NOTIFY pgrst, 'reload schema';
