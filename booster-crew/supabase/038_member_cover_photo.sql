-- =============================================================================
-- 038_member_cover_photo.sql
-- 회원 MY CARD 배경·뒷면 카드 배경 사진
--   · crew_members.cover_photo_url text null — Supabase Storage(crew-media)/https 이미지 URL
--   · /account '카드 배경 사진' 에서 업로드/교체/삭제 (프로필 원 아바타 avatar_url 과 별개)
--   · null 이면 MY CARD 앞면은 깔끔한 블루톤 라이트 기본 배경, 뒷면은 업로드 안내
--   · 재실행 안전(idempotent)
-- =============================================================================

ALTER TABLE public.crew_members
  ADD COLUMN IF NOT EXISTS cover_photo_url TEXT NULL;

COMMENT ON COLUMN public.crew_members.cover_photo_url IS
  'MY CARD 배경·뒷면 카드 배경 사진 URL — /account 카드 배경 사진에서 업로드 (crew-media Storage)';

NOTIFY pgrst, 'reload schema';
