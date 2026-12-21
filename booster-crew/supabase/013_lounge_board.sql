-- =============================================================================
-- 013_lounge_board.sql
-- 크루허브 광장 소통 피드 → 커뮤니티 게시판형 개편
--   · 조회수(view_count) 추가
--   · 카테고리 정리: 정보공유(info) · 대회(race) · 장비(gear) · 크루자랑(crew) · 질문(question)
--     기존 값 매핑: tips→info, joint_run→crew, free→question (race·gear 유지)
--   · 재실행 안전 (idempotent)
-- =============================================================================

ALTER TABLE public.crew_lounge_posts
  ADD COLUMN IF NOT EXISTS view_count INTEGER NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.crew_lounge_posts.view_count IS '광장 글 조회수 (상세 열람 시 +1)';

ALTER TABLE public.crew_lounge_posts DROP CONSTRAINT IF EXISTS crew_lounge_posts_category_check;

UPDATE public.crew_lounge_posts
   SET category = CASE category
     WHEN 'tips' THEN 'info'
     WHEN 'joint_run' THEN 'crew'
     WHEN 'free' THEN 'question'
     ELSE category
   END
 WHERE category IN ('tips', 'joint_run', 'free');

ALTER TABLE public.crew_lounge_posts
  ADD CONSTRAINT crew_lounge_posts_category_check
  CHECK (category IN ('info', 'race', 'gear', 'crew', 'question'));

CREATE INDEX IF NOT EXISTS crew_lounge_posts_category_created_idx
  ON public.crew_lounge_posts (category, pinned DESC, created_at DESC);

NOTIFY pgrst, 'reload schema';
