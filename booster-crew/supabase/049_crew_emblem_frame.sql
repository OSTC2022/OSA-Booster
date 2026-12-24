-- =============================================================================
-- 049_crew_emblem_frame.sql
-- 크루원(CrewOne) — 광장 원형 크루 엠블럼 테두리 꾸미기(크루 업적 해금제)
--   1) crews.emblem_frame TEXT (nullable) — 선택한 원형 테두리 프리셋 id
--      · null            : 자동(저장값 없음) — 기존처럼 활성 점수 TOP 3 골드 / 목표 달성 글로우 / 기본 화이트
--      · 'default'       : 클래식 화이트 명시 선택
--      · 'crewone' | 'mint' | 'sky' | 'royal' | 'coral' | 'gold' | 'aurora' | 'rose' | 'navy' | 'prism' | 'champion'
--        → lib/crew-emblem-frames.ts 의 업적 해금 프리셋 11종
--   2) 업적 해금 판정은 서버 API(/api/crew/emblem-frame)가 실제 크루 지표
--      (승인 크루원 수 · 누적 마일리지 · 정기런 개최 · 크루 뱃지 수 · 활성 점수 순위)로 재검증한다.
--      운영자 꾸미기 전체 해금(card_customization.adminUnlockAll === true)은 기존과 동일하게 예외 허용.
--   3) 기존 행 변경 없음 — 모두 NULL(자동) 유지. 재실행 안전(idempotent).
-- =============================================================================

ALTER TABLE public.crews
  ADD COLUMN IF NOT EXISTS emblem_frame TEXT;

COMMENT ON COLUMN public.crews.emblem_frame IS
  '광장 원형 크루 엠블럼 테두리 프리셋 id — null = 자동(TOP 3 골드·목표 글로우·기본 화이트), lib/crew-emblem-frames.ts';

NOTIFY pgrst, 'reload schema';
