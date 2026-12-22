-- =============================================================================
-- 037_member_records_public.sql
-- 내 러닝 기록 공개 / 비공개 설정
--   · crew_members.records_public boolean not null default true
--   · false(비공개)면 본인 /me 화면에서는 그대로 보이고,
--     다른 크루원에게 열리는 멤버 프로필 카드(GET /api/members/[id])의 '최근 러닝 기록'은 서버에서 비워 내려준다.
--   · 재실행 안전(idempotent)
-- =============================================================================

ALTER TABLE public.crew_members
  ADD COLUMN IF NOT EXISTS records_public BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN public.crew_members.records_public IS
  '내 러닝 기록 공개 여부 — true 공개(기본) / false 비공개(다른 크루원 프로필 카드에서 최근 러닝 기록 숨김)';

NOTIFY pgrst, 'reload schema';
