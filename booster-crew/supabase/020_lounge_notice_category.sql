-- 크루허브 v8: 광장 소통 피드 [공지] 말머리(category = 'notice') 허용
ALTER TABLE public.crew_lounge_posts
  DROP CONSTRAINT IF EXISTS crew_lounge_posts_category_check;

ALTER TABLE public.crew_lounge_posts
  ADD CONSTRAINT crew_lounge_posts_category_check
  CHECK (category = ANY (ARRAY['notice'::text, 'info'::text, 'race'::text, 'gear'::text, 'crew'::text, 'question'::text]));

NOTIFY pgrst, 'reload schema';
