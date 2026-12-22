-- =============================================================================
-- 045_crew_card_customization.sql
-- 크루원(CrewOne) — MY CREW 카드 꾸미기 (크루 뱃지 해금형)
--   1) crews.card_customization JSONB — { topColor, glow, badgeIds[] }
--      · topColor : 크루 대표색(crew, 기본) | blue | emerald | coral | gold | aurora
--      · glow     : none(기본) | blue | gold | aurora
--      · badgeIds : 대표 크루 뱃지 최대 3개 (획득한 단체 뱃지 id)
--   2) 기존 카드 테두리/글씨체(card_border_style · card_font_style)는 그대로 유지
--   · 재실행 안전(idempotent) · 기존 데이터 변경 없음(기본 '{}')
-- =============================================================================

ALTER TABLE public.crews
  ADD COLUMN IF NOT EXISTS card_customization JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.crews.card_customization IS
  'MY CREW 카드 꾸미기 JSON — { topColor, glow, badgeIds[] } · 크루 뱃지 해금형(lib/crew-card-custom.ts)';

NOTIFY pgrst, 'reload schema';
