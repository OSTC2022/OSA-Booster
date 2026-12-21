-- =============================================================================
-- 016_crewless_members.sql
-- 크루 나가기(탈퇴) + 무소속 회원(크루 없이 가입·광장·홈 이용) 지원
--   · crew_members.crew_id 를 NULL 허용 (무소속 회원)
--   · 무소속 회원도 계정·프로필·로그인 세션 정상 유지
--   · 재실행 안전 (idempotent)
-- =============================================================================

ALTER TABLE public.crew_members
  ALTER COLUMN crew_id DROP NOT NULL;

COMMENT ON COLUMN public.crew_members.crew_id IS '소속 크루 — NULL 이면 무소속 회원(광장·홈·가입 신청 가능)';

NOTIFY pgrst, 'reload schema';
