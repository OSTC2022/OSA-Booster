-- =============================================================================
-- 035_crew_cover_image.sql
-- 크루방 히어로 카드 커버(단체사진) 배경 이미지
--   · crews.cover_image_url text null — Supabase Storage(crew-media)/https 이미지 URL
--   · null 이면 기존 크루 대표 컬러 + 산뜻한 블루 그라데이션 배경 유지
--   · 재실행 안전(idempotent)
-- =============================================================================

ALTER TABLE public.crews
  ADD COLUMN IF NOT EXISTS cover_image_url TEXT NULL;

COMMENT ON COLUMN public.crews.cover_image_url IS
  '크루방 히어로 카드 배경 커버(단체사진) 이미지 URL — 크루장·운영진이 등록';

NOTIFY pgrst, 'reload schema';
