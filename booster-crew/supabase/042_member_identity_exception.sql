-- =============================================================================
-- 042_member_identity_exception.sql
-- crew_members_identity_unique_idx 를 부분 유니크 인덱스로 교체
--   · 일반 회원은 기존처럼 이름 + 생년월일6 + 성별1 중복 가입을 차단
--   · birth_date6 = '861213' AND gender_digit = '1' 조합은 중복 허용(여러 계정 생성 가능)
--   · 재실행 안전(idempotent)
-- =============================================================================

DROP INDEX IF EXISTS public.crew_members_identity_unique_idx;

CREATE UNIQUE INDEX IF NOT EXISTS crew_members_identity_unique_idx
  ON public.crew_members (name, birth_date6, gender_digit)
  WHERE (birth_date6 IS NOT NULL)
    AND (gender_digit IS NOT NULL)
    AND NOT (birth_date6 = '861213' AND gender_digit = '1');

COMMENT ON INDEX public.crew_members_identity_unique_idx
  IS '이름+생년월일6+성별1 중복 가입 차단(일부 생년월일+성별 조합은 예외로 중복 허용)';

NOTIFY pgrst, 'reload schema';
