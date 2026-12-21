-- =============================================================================
-- 012_crew_sessions.sql
-- 크루허브 로그인 세션 — 여러 기기·브라우저에서 동시에 로그인 유지 (단일 session_token 덮어쓰기 문제 해결)
--   · 로그인할 때마다 crew_sessions 에 새 토큰 행 추가 (기존 다른 기기 세션 유지)
--   · 쿠키는 60일(HttpOnly·SameSite=Lax·Secure·Path=/) 유지, DB 에서도 60일 만료 검증 + 슬라이딩 연장
--   · 기존 crew_members.session_token 값은 레거시 호환용으로 그대로 두고, getSession 이 함께 인정한다
--   · RLS ON + 정책 없음 + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   · 재실행 안전 (idempotent)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.crew_sessions (
  token TEXT PRIMARY KEY,
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  remember BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS crew_sessions_member_idx ON public.crew_sessions (member_id);
CREATE INDEX IF NOT EXISTS crew_sessions_expires_idx ON public.crew_sessions (expires_at);

COMMENT ON TABLE public.crew_sessions IS '크루허브 로그인 세션(다중 기기 유지) — 토큰·크루원·만료(60일)';
COMMENT ON COLUMN public.crew_sessions.expires_at IS '세션 만료 시각 — 사용할 때마다 60일 연장(슬라이딩)';

-- 기존 로그인 토큰(crew_members.session_token)을 세션 테이블로 이관 — 업데이트 없이 바로 로그인 유지
INSERT INTO public.crew_sessions (token, member_id, remember, expires_at)
SELECT m.session_token, m.id, TRUE, now() + interval '60 days'
  FROM public.crew_members m
 WHERE m.session_token IS NOT NULL
   AND length(trim(m.session_token)) > 0
ON CONFLICT (token) DO NOTHING;

ALTER TABLE public.crew_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_sessions FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';
