-- =============================================================================
-- 009_crew_approval_gate.sql
-- 새 크루 개설 자동 승인 게이트 — 첫 신청자 포함 10명이 모이면 pending → approved
--   · crews.approval_status : 'pending' (개설 승인 대기) | 'approved' (정식 승인)
--   · 대기 중인 크루는 메인 홈 '다른 크루 둘러보기' · 광장 '크루 탐색' · 대항전 랭킹 · 대항전 참전에 노출하지 않는다.
--   · 기존 크루(부스터 러닝크루)는 'approved'로 백필한다.
--   · 재실행 안전 (idempotent)
-- =============================================================================

alter table public.crews add column if not exists approval_status text;

update public.crews set approval_status = 'approved' where approval_status is null;
update public.crews set approval_status = 'approved' where invite_code = 'BOOSTER';

alter table public.crews alter column approval_status set default 'pending';
alter table public.crews alter column approval_status set not null;

alter table public.crews drop constraint if exists crews_approval_status_check;
alter table public.crews add constraint crews_approval_status_check
  check (approval_status in ('pending', 'approved'));

create index if not exists crews_approval_status_idx on public.crews (approval_status);

comment on column public.crews.approval_status is '개설 승인 상태 — pending(첫 신청자 포함 10명 미만) / approved(정식 개설)';

notify pgrst, 'reload schema';
