-- 크루허브: 크루 공개 인스타그램 아이디 (@ 제외 순수 handle, 선택/공개)
ALTER TABLE public.crews ADD COLUMN IF NOT EXISTS instagram_handle TEXT;

COMMENT ON COLUMN public.crews.instagram_handle IS '크루 공개 인스타그램 아이디(@ 제외 순수 handle, 영문·숫자·._ 1~30자) — 크루장이 /crew 에서 설정, 크루 카드·크루 소개 모달·크루방 상단 카드에 표시';

NOTIFY pgrst, 'reload schema';
