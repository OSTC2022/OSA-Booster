-- 크루허브: 회원가입 이메일 6자리 인증 + 중복가입 방지 유니크 제약 + 크루 소유자 백필
CREATE TABLE IF NOT EXISTS public.crew_email_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  verified_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS crew_email_verifications_email_idx
  ON public.crew_email_verifications (lower(email), created_at DESC);

-- 중복 가입 원천 차단 (기존 데이터 충돌 없는 부분 유니크 인덱스)
CREATE UNIQUE INDEX IF NOT EXISTS crew_members_phone_unique_idx
  ON public.crew_members (phone);

CREATE UNIQUE INDEX IF NOT EXISTS crew_members_email_lower_unique_idx
  ON public.crew_members (lower(email))
  WHERE email IS NOT NULL AND btrim(email) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS crew_members_identity_unique_idx
  ON public.crew_members (name, birth_date6, gender_digit)
  WHERE birth_date6 IS NOT NULL AND gender_digit IS NOT NULL;

-- 크루 개설(signup mode=create) 시 누락됐던 owner_member_id 안전 백필
UPDATE public.crews c
SET owner_member_id = m.id
FROM public.crew_members m
WHERE m.crew_id = c.id
  AND m.crew_role = 'owner'
  AND c.owner_member_id IS NULL;

NOTIFY pgrst, 'reload schema';
