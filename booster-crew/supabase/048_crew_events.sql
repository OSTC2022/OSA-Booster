-- =============================================================================
-- 048_crew_events.sql
-- 크루원(CrewOne) — 크루방 캘린더 & 크루 카드 D-Day 배지
--   1) crew_events : 크루 일정(정모 · 번개 · 훈련 · 대회 · 기타)
--      · event_date DATE · start_time(HH:MM, 선택) · location(선택) · memo(선택)
--      · is_pinned_dday : '크루 카드 D-Day로 고정' 여부 — 크루당 최대 1개(부분 유니크 인덱스)
--      · 쓰기(등록·수정·삭제)는 서버 API(/api/crew/events)에서 로그인 세션 + 크루장·운영진·플랫폼 관리자 검증 후 수행
--   2) 크루 카드 D-Day 설정은 crews.card_customization JSONB 에 함께 저장(스키마 변경 없음)
--      · ddaySetting: { enabled, sourceType: 'auto'|'event'|'race', eventId?, raceId?, label?, targetDate? }
--   3) RLS: 전면 차단(정책 없음) + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   · 재실행 안전(idempotent) · 기존 테이블/데이터 변경 없음
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.crew_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT '정모',
  event_date DATE NOT NULL,
  start_time TEXT,
  location TEXT,
  memo TEXT,
  is_pinned_dday BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_events_type_check CHECK (event_type IN ('정모', '번개', '훈련', '대회', '기타')),
  CONSTRAINT crew_events_title_len_check CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
  CONSTRAINT crew_events_time_check CHECK (
    start_time IS NULL OR start_time = '' OR start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ),
  CONSTRAINT crew_events_location_len_check CHECK (location IS NULL OR char_length(location) <= 120),
  CONSTRAINT crew_events_memo_len_check CHECK (memo IS NULL OR char_length(memo) <= 500)
);

CREATE INDEX IF NOT EXISTS crew_events_crew_date_idx
  ON public.crew_events (crew_id, event_date);

-- '크루 카드 D-Day로 고정' 은 크루당 1개 일정만
CREATE UNIQUE INDEX IF NOT EXISTS crew_events_one_pinned_uidx
  ON public.crew_events (crew_id) WHERE is_pinned_dday;

ALTER TABLE public.crew_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_events FROM anon, authenticated;

COMMENT ON TABLE public.crew_events IS
  '크루방 캘린더 크루 일정(정모·번개·훈련·대회·기타) — 쓰기는 서버 API 에서 크루장·운영진·플랫폼 관리자만 허용';
COMMENT ON COLUMN public.crew_events.event_type IS
  '일정 종류 — 정모 | 번개 | 훈련 | 대회 | 기타';
COMMENT ON COLUMN public.crew_events.start_time IS
  '시작 시각 HH:MM (한국 시간, 선택)';
COMMENT ON COLUMN public.crew_events.is_pinned_dday IS
  '크루 카드 D-Day 배지 고정 대상 여부(크루당 1개) — crews.card_customization.ddaySetting.eventId 와 함께 관리';

NOTIFY pgrst, 'reload schema';
