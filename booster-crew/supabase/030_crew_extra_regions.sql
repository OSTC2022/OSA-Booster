-- =============================================================================
-- 030_crew_extra_regions.sql
-- 크루 활동 지역 복수 등록 — crews.extra_regions JSONB (기본 [])
--   · 기존 단일 컬럼(region / region_city / main_spot)은 대표(1순위) 활동 지역으로 유지
--   · 추가 활동 지역: [{"region":"경기도","regionCity":"화성시","mainSpot":"동탄 호수공원"}, ...]
--   · 대표 1개 + 추가 최대 4개 = 총 5개까지 저장 (서버 검증)
--   · 재실행 안전(idempotent)
-- =============================================================================

ALTER TABLE public.crews
  ADD COLUMN IF NOT EXISTS extra_regions JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.crews.extra_regions IS
  '추가 활동 지역 목록 [{region, regionCity, mainSpot}] — 대표 활동 지역(region/region_city/main_spot)은 1순위로 유지';

NOTIFY pgrst, 'reload schema';
