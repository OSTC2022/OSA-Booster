-- =============================================================================
-- 031_official_record_proof_image.sql
-- 공식기록 랭킹 — 증빙 링크가 없을 때 대회 기록증 사진 첨부 지원
--   · crew_official_records.proof_image_url TEXT NULL (crew-media 버킷 업로드 URL)
--   · 증빙 링크(proof_url) 또는 기록증 사진(proof_image_url) 중 최소 1개 이상 첨부
--   · 재실행 안전(idempotent)
-- =============================================================================

ALTER TABLE public.crew_official_records
  ADD COLUMN IF NOT EXISTS proof_image_url TEXT;

COMMENT ON COLUMN public.crew_official_records.proof_image_url IS
  '대회 기록증 사진 URL (crew-media 버킷, 1장 자동 압축 업로드) — 증빙 링크가 없을 때 대체 증빙으로 사용';

NOTIFY pgrst, 'reload schema';
