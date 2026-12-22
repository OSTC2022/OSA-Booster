-- =============================================================================
-- 039_member_card_customization.sql
-- 크루원(CrewOne) — MY CARD 꾸미기 설정 저장 컬럼 (idempotent)
--   · crew_members.card_customization JSONB:
--       { "topColor": "blue|slate|mint|emerald|coral|gold|indigo|aurora|midnight",
--         "frame":    "simple|silver|gold|aurora",
--         "pbTone":   "classic|navy|gold|midnight",
--         "badgeIds": ["pb_full_sub3", "..."] (획득한 대표 뱃지 최대 3개) }
--   · 해금 조건(뱃지 개수·월 100km·Sub-3)은 서버(lib/card-custom.ts)에서 검증한다.
--   · crew_* 테이블과 같은 원칙: RLS ON + 정책 없음 → 앱 서버(service role)만 접근.
--   · 재실행 안전.
-- =============================================================================

ALTER TABLE public.crew_members
  ADD COLUMN IF NOT EXISTS card_customization JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.crew_members.card_customization IS
  'MY CARD 꾸미기 설정 JSON — { topColor, frame, pbTone, badgeIds[] } (해금 조건은 서버에서 검증)';

NOTIFY pgrst, 'reload schema';
