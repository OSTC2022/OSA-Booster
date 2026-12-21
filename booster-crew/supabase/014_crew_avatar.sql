-- =============================================================================
-- 014_crew_avatar.sql
-- 크루 대표 사진(아바타) — /crew 에서 이미지 업로드(리사이즈 data URL) 또는 이미지 URL 로 설정
--   · 미설정(NULL)이면 화면에서 크루 대표 색상 + 이니셜 아바타를 자동으로 그린다
--   · 재실행 안전 (idempotent)
-- =============================================================================

ALTER TABLE public.crews
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

COMMENT ON COLUMN public.crews.avatar_url IS '크루 대표 사진 — https 이미지 URL 또는 리사이즈된 data:image URL (NULL 이면 색상+이니셜 아바타)';

NOTIFY pgrst, 'reload schema';
