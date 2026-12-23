-- =============================================================================
-- 046_crew_recruiting.sql
-- 크루원(CrewOne) — 크루원 모집 마감 / 다시 받기
--   · crews.is_recruiting BOOLEAN NOT NULL DEFAULT true
--       - true  : 모집 중 (기본 — 신규 가입 신청 가능)
--       - false : 모집 마감 — 가입 신청 API(크루 코드 가입·추가 신청·초대 링크) 403 차단,
--                 광장 상세 모달·초대 링크 페이지에 '모집 마감' 배지 + 신청 버튼 비활성화
--       - 기존 크루원 활동·훈련표·마일리지·출석·대항전에는 영향 없음
--   · 재실행 안전(idempotent) · 기존 데이터 변경 없음(기본 true)
-- =============================================================================

ALTER TABLE public.crews
  ADD COLUMN IF NOT EXISTS is_recruiting BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN public.crews.is_recruiting IS
  '신규 크루원 모집 여부 — true(모집 중, 기본) / false(모집 마감) · 크루장·운영진이 /crew 가입 승인 탭에서 전환';

NOTIFY pgrst, 'reload schema';
