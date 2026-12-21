-- 크루허브: 개인 프로필 사진 (원형 크롭 256×256 JPEG data URL)
ALTER TABLE public.crew_members ADD COLUMN IF NOT EXISTS avatar_url TEXT;

NOTIFY pgrst, 'reload schema';
