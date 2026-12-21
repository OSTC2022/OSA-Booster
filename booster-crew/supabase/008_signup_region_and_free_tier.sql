-- =============================================================================
-- 008_signup_region_and_free_tier.sql
-- 크루허브 회원가입 확장 · 3단계 활동 지역 · 베이직(무료) 고정
--   · crew_members : birth_date6 (생년월일 앞 6자리, 'YYMMDD'), gender_digit (주민번호 뒷자리 1자리 '1'~'4'), address (주소)
--                    → 본인(/me · /api/me) 외 공개 API(/api/members/[id]·랭킹·크루원 목록·광장·크루방)에 절대 내보내지 않는다.
--                    → 기존 PB 컬럼(pb_5k, pb_10k, pb_half, pb_full)을 회원가입 입력과 연결한다.
--   · crews        : region_city (2단계 시/군/구, 예: 오산시), main_spot (3단계 메인 활동 장소, 비우면 NULL)
--                    region(1단계 시/도)은 17개 시/도 전체 이름으로 이관한다. (서울 → 서울특별시, 경기 → 경기도 …)
--                    description(크루 소개)은 50자 이내로 제한한다.
--   · 재실행 안전 (idempotent) — Supabase SQL Editor / Management API에서 실행
-- =============================================================================

alter table public.crew_members add column if not exists birth_date6 text;
alter table public.crew_members add column if not exists gender_digit text;
alter table public.crew_members add column if not exists address text;

alter table public.crews add column if not exists region_city text;
alter table public.crews add column if not exists main_spot text;

alter table public.crew_members drop constraint if exists crew_members_birth_date6_check;
alter table public.crew_members add constraint crew_members_birth_date6_check
  check (birth_date6 is null or birth_date6 ~ '^[0-9]{6}$');

alter table public.crew_members drop constraint if exists crew_members_gender_digit_check;
alter table public.crew_members add constraint crew_members_gender_digit_check
  check (gender_digit is null or gender_digit in ('1', '2', '3', '4'));

-- 크루 소개(description) 50자 이내
update public.crews set description = left(description, 50)
  where description is not null and char_length(description) > 50;
alter table public.crews drop constraint if exists crews_description_len_check;
alter table public.crews add constraint crews_description_len_check
  check (description is null or char_length(description) <= 50);

-- 활동 지역: 기존 짧은 지역 코드 → 17개 시/도 전체 이름
alter table public.crews drop constraint if exists crews_region_check;
update public.crews set region = case region
  when '서울' then '서울특별시'
  when '경기' then '경기도'
  when '인천' then '인천광역시'
  when '부산' then '부산광역시'
  when '대구' then '대구광역시'
  when '대전' then '대전광역시'
  when '광주' then '광주광역시'
  when '울산' then '울산광역시'
  when '세종' then '세종특별자치시'
  when '강원' then '강원특별자치도'
  when '충북' then '충청북도'
  when '충남' then '충청남도'
  when '전북' then '전북특별자치도'
  when '전남' then '전라남도'
  when '경북' then '경상북도'
  when '경남' then '경상남도'
  when '제주' then '제주특별자치도'
  else '서울특별시' end
where region is not null;
update public.crews set region = '서울특별시' where region is null;
alter table public.crews alter column region set default '서울특별시';
alter table public.crews alter column region set not null;
alter table public.crews add constraint crews_region_check
  check (region in (
    '서울특별시', '부산광역시', '대구광역시', '인천광역시', '광주광역시', '대전광역시', '울산광역시', '세종특별자치시',
    '경기도', '강원특별자치도', '충청북도', '충청남도', '전북특별자치도', '전라남도', '경상북도', '경상남도', '제주특별자치도'
  ));

create index if not exists crews_region_city_idx on public.crews (region, region_city);

-- 요금제는 베이직(무료) 고정 — 기존 크루도 베이직으로 맞추고, 무료 체험 상태는 이용 중(active)으로 전환
update public.crews set plan = 'basic' where plan is distinct from 'basic';
update public.crews set subscription_status = 'active', trial_ends_at = null
  where subscription_status = 'trialing';

-- 1호 크루(부스터 러닝크루) 지역은 경기도 > 오산시
update public.crews set region = '경기도', region_city = '오산시'
  where invite_code = 'BOOSTER';

comment on column public.crew_members.birth_date6 is '생년월일 앞 6자리(YYMMDD) — 본인 전용 정보, 공개 API 노출 금지';
comment on column public.crew_members.gender_digit is '주민등록번호 뒷자리 1자리(1~4, 성별) — 본인 전용 정보, 공개 API 노출 금지';
comment on column public.crew_members.address is '주소(경품·대회 안내용) — 본인 전용 정보, 공개 API 노출 금지';
comment on column public.crews.region_city is '활동 지역 2단계 — 시/군/구';
comment on column public.crews.main_spot is '활동 지역 3단계 — 메인 활동 장소(수기, 비우면 NULL)';

notify pgrst, 'reload schema';
