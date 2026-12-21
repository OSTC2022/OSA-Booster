-- 크루허브: 회원 공개 인스타그램 아이디 (@ 제외 순수 handle, 선택/공개)
ALTER TABLE public.crew_members ADD COLUMN IF NOT EXISTS instagram_handle TEXT;

COMMENT ON COLUMN public.crew_members.instagram_handle IS '공개 인스타그램 아이디(@ 제외 순수 handle, 영문·숫자·._ 1~30자) — 선택 입력, 홈 마이 카드·공개 프로필 카드에 표시';

NOTIFY pgrst, 'reload schema';
