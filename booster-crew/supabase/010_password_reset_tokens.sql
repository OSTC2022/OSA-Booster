-- =============================================================================
-- 010_password_reset_tokens.sql
-- 크루허브 비밀번호 찾기 — 일회용 재설정 토큰 (30분 만료, 1회 사용)
--   · token_hash  : sha256(token) — 검증은 해시로만 한다.
--   · token_plain : 플랫폼 관리자(/admin)가 재설정 링크를 확인·복사해 전달할 수 있는 보조용.
--                   공개 API 응답에는 절대 내보내지 않으며, 사용(used_at) 또는 만료 후 폐기(NULL)한다.
--   · 재실행 안전 (idempotent)
-- =============================================================================

create table if not exists public.crew_password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.crew_members(id) on delete cascade,
  token_hash text not null unique,
  token_plain text,
  expires_at timestamptz not null,
  used_at timestamptz,
  requested_contact text,
  created_at timestamptz not null default now()
);

create index if not exists crew_password_reset_tokens_member_idx
  on public.crew_password_reset_tokens (member_id, created_at desc);
create index if not exists crew_password_reset_tokens_expires_idx
  on public.crew_password_reset_tokens (expires_at);

alter table public.crew_password_reset_tokens enable row level security;
revoke all on public.crew_password_reset_tokens from anon, authenticated;

comment on column public.crew_password_reset_tokens.token_hash is 'sha256(reset token) — 검증용';
comment on column public.crew_password_reset_tokens.token_plain is '관리자 전달 보조용 원문 토큰 — 사용/만료 후 NULL로 폐기';
comment on column public.crew_password_reset_tokens.expires_at is '만료 시각 (요청 후 30분)';

notify pgrst, 'reload schema';
