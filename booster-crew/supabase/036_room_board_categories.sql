-- =============================================================================
-- 036_room_board_categories.sql
-- 크루방 게시판 말머리(카테고리) 분리·정리
--   기존: notice · meetup · training · course · gear (5종)
--   신규: notice · regular · flash · training · free · course · race · qna (8종)
--     · 정기런 / 번개  → regular / flash (모임 일시·장소·참석 RSVP 공통)
--     · 훈련인증 / 자유 → training / free
--     · 코스 / 대회     → course / race
--     · 장비·질문       → qna (Q&A)
--   · 기존 게시글은 제목·내용에 맞춰 자연스럽게 재분류
--   · 재실행 안전(idempotent): 이전 CHECK 제약(meetup 포함)이 있을 때만 1회 변환
-- =============================================================================

DO $$
DECLARE
  has_old_check BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.crew_posts'::regclass
      AND conname = 'crew_posts_category_check'
      AND pg_get_constraintdef(oid) LIKE '%''meetup''%'
  ) INTO has_old_check;

  IF has_old_check THEN
    ALTER TABLE public.crew_posts DROP CONSTRAINT crew_posts_category_check;

    UPDATE public.crew_posts
       SET category = CASE
         WHEN category = 'notice' THEN 'notice'
         WHEN category = 'meetup' AND (title ILIKE '%정기런%' OR content ILIKE '%정기런%') THEN 'regular'
         WHEN category = 'meetup' THEN 'flash'
         WHEN category = 'course' THEN 'course'
         WHEN category = 'gear' THEN 'qna'
         WHEN category = 'training' THEN 'free'
         ELSE 'free'
       END,
       updated_at = now();
  END IF;
END $$;

ALTER TABLE public.crew_posts DROP CONSTRAINT IF EXISTS crew_posts_category_check;
ALTER TABLE public.crew_posts
  ADD CONSTRAINT crew_posts_category_check
  CHECK (category = ANY (ARRAY['notice', 'regular', 'flash', 'training', 'free', 'course', 'race', 'qna']));

NOTIFY pgrst, 'reload schema';
