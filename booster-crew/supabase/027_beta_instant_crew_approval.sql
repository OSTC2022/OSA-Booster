-- =============================================================================
-- 027_beta_instant_crew_approval.sql
-- 크루허브 플랫폼 설정: 베타 모드(새 크루 개설 즉시 승인) ON/OFF
--   · 기존 crew_site_settings(key/value JSONB) 테이블에 저장
--     key = 'beta_instant_crew_approval', value = {"enabled": true} (기본값 true = 베타 모드 ON)
--   · ON  : 새 크루 개설 즉시 정식 승인(approval_status = 'approved', 개설자 owner·approved)
--   · OFF : 기존처럼 첫 신청자 포함 10명이 모일 때까지 개설 승인 대기(pending)
--   · 크루 코드로 기존 크루에 가입 신청하는 경우는 ON/OFF 와 무관하게 크루장·운영진 승인 대기 → 승인 후 입장
--   · 재실행 안전(idempotent) — 이미 값이 있으면 덮어쓰지 않는다
-- =============================================================================

INSERT INTO public.crew_site_settings (key, value)
VALUES ('beta_instant_crew_approval', '{"enabled": true}'::jsonb)
ON CONFLICT (key) DO NOTHING;

NOTIFY pgrst, 'reload schema';
