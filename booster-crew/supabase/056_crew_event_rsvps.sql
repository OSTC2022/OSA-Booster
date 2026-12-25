-- =============================================================================
-- 056_crew_event_rsvps.sql
-- 크루원(CrewOne) — 공개 캘린더(/cal/{token}) 비로그인 간편 참여 체크(RSVP)
--   1) crew_event_rsvps : 로그인 없이 공유 링크로 들어온 러너가 이름(닉네임)만으로 남기는 참여 체크
--      · target_type 'event'   → crew_events 일정(반복 일정은 occurrence_date 회차별로 1건)
--      · target_type 'regular' → crew_training_days 정기런(is_regular_run) 그 날짜 1건
--      · nickname     1~20자 이름/닉네임만 저장 (전화번호·이메일 등 개인정보는 받지 않는다)
--      · nickname_key lower(trim) — 같은 일정·날짜에 같은 닉네임 중복 방지(유니크 인덱스)
--      · guest_key_hash — 브라우저가 만든 임의의 확인 키의 SHA-256(원문 미저장) · 본인 취소 판별용
--   2) crew_calendar_shares.rsvp_enabled BOOLEAN NOT NULL DEFAULT true
--      — 크루장·운영진이 공개 캘린더의 참여 체크 받기를 끄고 켤 수 있다(기본 켜짐)
--   3) 조회·쓰기 모두 앱 서버(service role)가 공유 토큰/로그인 세션을 검증한 뒤 수행
--      — 운영진(크루장·운영진·플랫폼 관리자)은 참여 체크를 대신 삭제할 수 있다
--   4) RLS: 전면 차단(정책 없음) + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   · 재실행 안전(idempotent) · 기존 테이블/데이터 변경 없음(새 컬럼 기본값 true)
-- =============================================================================

ALTER TABLE public.crew_calendar_shares
  ADD COLUMN IF NOT EXISTS rsvp_enabled BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN public.crew_calendar_shares.rsvp_enabled IS
  '공개 캘린더(/cal/{token}) 비로그인 간편 참여 체크 받기 — 기본 true, 크루장·운영진이 끄고 켤 수 있다';

CREATE TABLE IF NOT EXISTS public.crew_event_rsvps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL,
  event_id UUID REFERENCES public.crew_events(id) ON DELETE CASCADE,
  training_day_id UUID REFERENCES public.crew_training_days(id) ON DELETE CASCADE,
  occurrence_date DATE NOT NULL,
  nickname TEXT NOT NULL,
  nickname_key TEXT NOT NULL,
  guest_key_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_event_rsvps_target_type_check CHECK (target_type IN ('event', 'regular')),
  CONSTRAINT crew_event_rsvps_target_ref_check CHECK (
    (target_type = 'event' AND event_id IS NOT NULL AND training_day_id IS NULL)
    OR (target_type = 'regular' AND training_day_id IS NOT NULL AND event_id IS NULL)
  ),
  CONSTRAINT crew_event_rsvps_nickname_len_check CHECK (char_length(btrim(nickname)) BETWEEN 1 AND 20)
);

CREATE INDEX IF NOT EXISTS crew_event_rsvps_crew_date_idx
  ON public.crew_event_rsvps (crew_id, occurrence_date);
CREATE INDEX IF NOT EXISTS crew_event_rsvps_event_idx
  ON public.crew_event_rsvps (event_id, occurrence_date);
CREATE INDEX IF NOT EXISTS crew_event_rsvps_training_idx
  ON public.crew_event_rsvps (training_day_id, occurrence_date);
CREATE INDEX IF NOT EXISTS crew_event_rsvps_guest_idx
  ON public.crew_event_rsvps (crew_id, guest_key_hash);

-- 같은 크루 · 같은 날짜 · 같은 대상(일정/정기런) 에 같은 닉네임은 1번만
CREATE UNIQUE INDEX IF NOT EXISTS crew_event_rsvps_unique_nickname_uidx
  ON public.crew_event_rsvps (crew_id, occurrence_date, nickname_key, (COALESCE(event_id, training_day_id)));

ALTER TABLE public.crew_event_rsvps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_event_rsvps FROM anon, authenticated;

COMMENT ON TABLE public.crew_event_rsvps IS
  '공개 캘린더 비로그인 간편 참여 체크(RSVP) — 이름(닉네임)만 저장, 전화번호 등 개인정보 없음. 조회·쓰기는 서버 API 에서 공유 토큰 검증 후';
COMMENT ON COLUMN public.crew_event_rsvps.occurrence_date IS
  '참여 체크 대상 날짜 — 반복 일정은 회차 날짜별로 따로 센다';
COMMENT ON COLUMN public.crew_event_rsvps.nickname_key IS
  '중복 방지용 소문자 닉네임 키(lower(trim(nickname)))';
COMMENT ON COLUMN public.crew_event_rsvps.guest_key_hash IS
  '브라우저 임의 확인 키(guestKey)의 SHA-256 — 원문은 저장하지 않으며 본인 취소 판별에만 쓴다';

NOTIFY pgrst, 'reload schema';
