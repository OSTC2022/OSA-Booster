-- 007_member_accounts.sql
-- 크루허브 정식 회원가입·로그인 — crew_members 계정 컬럼 (재실행 안전)
--  · username      : 로그인 아이디(소문자 저장, 이메일도 허용). 기존 회원은 NULL → 이름+연락처로 입장 후 /me에서 등록
--  · password_hash : scrypt$<salt>$<hash> (node:crypto scryptSync, 16바이트 salt / 64바이트 hash)
--  · email         : 기존 컬럼 재사용 (아이디가 이메일이면 함께 저장)

alter table crew_members add column if not exists username text;
alter table crew_members add column if not exists password_hash text;

-- 아이디는 대소문자 구분 없이 유일 (NULL 허용: 기존 회원)
create unique index if not exists crew_members_username_lower_unique
  on crew_members (lower(username))
  where username is not null;

comment on column crew_members.username is '크루허브 로그인 아이디(이메일 가능, 소문자 저장)';
comment on column crew_members.password_hash is 'scrypt$<saltHex>$<hashHex> 비밀번호 해시';
