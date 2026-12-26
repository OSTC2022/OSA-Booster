-- =============================================================================
-- 058_member_last_active.sql
-- 회원 마지막 접속 시각 — 운영자 콘솔 「총회원」 목록·상세 표시 + 접속일순 정렬용
--   · crew_sessions.last_seen_at 최댓값(세션 생성 시각 포함)으로 기존 회원 백필 → 바로 실제 날짜 표시
--   · 이후 lib/auth.ts 의 getSession(세션 검증) / issueSession(로그인) 이 5분 쓰로틀에 한 번만 갱신
--     (fire-and-forget, 실패해도 로그인·인증에 영향 없음)
--   · 한 번도 접속한 적 없는 회원은 NULL → UI 에서 「접속 기록 없음」
--   · 재실행 안전 (idempotent)
-- =============================================================================

ALTER TABLE public.crew_members ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;

UPDATE public.crew_members m
   SET last_active_at = s.max_seen
  FROM (
    SELECT member_id, MAX(last_seen_at) AS max_seen
      FROM public.crew_sessions
     GROUP BY member_id
  ) s
 WHERE m.id = s.member_id
   AND (m.last_active_at IS NULL OR m.last_active_at < s.max_seen);

CREATE INDEX IF NOT EXISTS crew_members_last_active_idx ON public.crew_members (last_active_at DESC NULLS LAST);

COMMENT ON COLUMN public.crew_members.last_active_at IS '마지막 접속 시각 — getSession(5분 쓰로틀)·로그인 시 갱신, 총회원 접속일 표시·정렬';

NOTIFY pgrst, 'reload schema';
