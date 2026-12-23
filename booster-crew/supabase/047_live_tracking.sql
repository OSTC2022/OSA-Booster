-- =============================================================================
-- 047_live_tracking.sql
-- 크루원(CrewOne) — 대회 라이브 트래킹 & 응원방 MVP
--   · live_rooms    : 응원방 (대회명·날짜·출발 시각·거리·상태·간단 GPX 코스·공유 코드·공식 기록 조회 URL)
--   · live_runners  : 응원방 러너 (배번·이름·목표 페이스·출발 오프셋·색)
--   · live_splits   : 러너 구간 통과 기록(실측) — manual | official | gps
--   · live_cheers   : 응원 피드 (비로그인 방문자도 이름만 입력해 응원 반응·한 줄 응원 가능)
--
--   · 위치 계산(현재 예상 km · 다음 체크포인트 ETA · 예상 완주 시각)은 lib/live-tracking.ts 에서
--     가장 최근 '실측' 통과 기록의 구간 페이스 → 없으면 목표 페이스 순으로 계산한다.
--   · RLS: 공개 응원방 데이터(rooms/runners/splits/cheers)는 누구나 읽을 수 있고,
--          클라이언트 직접 쓰기 정책은 두지 않는다(기본 거부).
--          모든 쓰기(방 생성·수정·삭제, 러너/기록 입력, 응원 등록)는 서버 API(service role)에서
--          방장(created_by)·등록자·해당 크루 운영진(owner/manager)·플랫폼 관리자 권한을 검증한 뒤 수행한다.
--   · 재실행 안전(idempotent) · 기존 테이블/데이터 변경 없음
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.live_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- 기존 광장/크루 대회 일정(crew_shared_marathons)과 선택 연결
  race_id UUID REFERENCES public.crew_shared_marathons(id) ON DELETE SET NULL,
  crew_id UUID REFERENCES public.crews(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  race_date DATE NOT NULL,
  -- 한국 시간 기준 출발 시각(HH:MM)
  start_time TEXT NOT NULL DEFAULT '09:00',
  distance_km NUMERIC(6, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'upcoming',
  -- 단순화된 코스 좌표 [[lat, lng, km], ...] — nullable
  course_gpx_json JSONB,
  -- 공유 링크용 짧은 코드(소문자+숫자 6~12자)
  share_code TEXT NOT NULL,
  official_results_url TEXT,
  created_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT live_rooms_status_check CHECK (status IN ('upcoming', 'live', 'ended')),
  CONSTRAINT live_rooms_distance_check CHECK (distance_km > 0 AND distance_km <= 500),
  CONSTRAINT live_rooms_start_time_check CHECK (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT live_rooms_title_len_check CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  CONSTRAINT live_rooms_share_code_key UNIQUE (share_code),
  CONSTRAINT live_rooms_share_code_format_check CHECK (share_code ~ '^[a-z0-9]{6,12}$')
);

CREATE INDEX IF NOT EXISTS live_rooms_race_date_idx ON public.live_rooms (race_date DESC);
CREATE INDEX IF NOT EXISTS live_rooms_status_idx ON public.live_rooms (status);
CREATE INDEX IF NOT EXISTS live_rooms_created_by_idx ON public.live_rooms (created_by);

CREATE TABLE IF NOT EXISTS public.live_runners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.live_rooms(id) ON DELETE CASCADE,
  -- 크루원 계정과 연결(선택) — 연결되면 본인도 자기 구간 통과 기록을 입력할 수 있다
  member_id UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  bib_number TEXT NOT NULL,
  -- 목표 페이스(초/km) — 없으면 예상 위치·ETA 계산 불가(실측 기록이 생기면 그때부터 계산)
  target_pace_sec_per_km INTEGER,
  -- 출발 오프셋(초) — 단체 출발이 아닌 경우(선택)
  start_offset_sec INTEGER NOT NULL DEFAULT 0,
  color TEXT NOT NULL DEFAULT '#2563eb',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT live_runners_name_len_check CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 30),
  CONSTRAINT live_runners_bib_len_check CHECK (char_length(btrim(bib_number)) BETWEEN 1 AND 12),
  CONSTRAINT live_runners_target_pace_check CHECK (
    target_pace_sec_per_km IS NULL OR (target_pace_sec_per_km BETWEEN 120 AND 1800)
  ),
  CONSTRAINT live_runners_start_offset_check CHECK (start_offset_sec BETWEEN 0 AND 86400),
  CONSTRAINT live_runners_color_check CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  CONSTRAINT live_runners_room_bib_key UNIQUE (room_id, bib_number)
);

CREATE INDEX IF NOT EXISTS live_runners_room_idx ON public.live_runners (room_id, created_at);
CREATE INDEX IF NOT EXISTS live_runners_member_idx ON public.live_runners (member_id);

CREATE TABLE IF NOT EXISTS public.live_splits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  runner_id UUID NOT NULL REFERENCES public.live_runners(id) ON DELETE CASCADE,
  -- 구간 통과 지점(km) — 예: 5, 10, 15, 21.1, 30, 35, 골인(대회 거리)
  checkpoint_km NUMERIC(6, 2) NOT NULL,
  passed_at TIMESTAMPTZ NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT live_splits_source_check CHECK (source IN ('manual', 'official', 'gps')),
  CONSTRAINT live_splits_checkpoint_check CHECK (checkpoint_km > 0 AND checkpoint_km <= 500),
  CONSTRAINT live_splits_runner_checkpoint_key UNIQUE (runner_id, checkpoint_km)
);

CREATE INDEX IF NOT EXISTS live_splits_runner_idx ON public.live_splits (runner_id, checkpoint_km);

CREATE TABLE IF NOT EXISTS public.live_cheers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES public.live_rooms(id) ON DELETE CASCADE,
  runner_id UUID REFERENCES public.live_runners(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  message TEXT,
  emoji TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT live_cheers_author_len_check CHECK (char_length(btrim(author_name)) BETWEEN 1 AND 20),
  CONSTRAINT live_cheers_message_len_check CHECK (message IS NULL OR char_length(message) <= 120),
  CONSTRAINT live_cheers_content_check CHECK (
    (emoji IS NOT NULL AND char_length(emoji) BETWEEN 1 AND 8)
    OR (message IS NOT NULL AND char_length(btrim(message)) > 0)
  )
);

CREATE INDEX IF NOT EXISTS live_cheers_room_created_idx ON public.live_cheers (room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS live_cheers_runner_idx ON public.live_cheers (runner_id);

-- RLS — 공개 읽기만 허용, 쓰기는 서버(service role)에서 권한 검증 후 수행
ALTER TABLE public.live_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_runners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_cheers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS live_rooms_public_read ON public.live_rooms;
CREATE POLICY live_rooms_public_read ON public.live_rooms
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS live_runners_public_read ON public.live_runners;
CREATE POLICY live_runners_public_read ON public.live_runners
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS live_splits_public_read ON public.live_splits;
CREATE POLICY live_splits_public_read ON public.live_splits
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS live_cheers_public_read ON public.live_cheers;
CREATE POLICY live_cheers_public_read ON public.live_cheers
  FOR SELECT TO anon, authenticated USING (true);

COMMENT ON TABLE public.live_rooms IS
  '크루원 대회 라이브 트래킹 응원방 — 방 생성/수정/삭제·러너/기록 입력은 서버 API 에서 방장(created_by)·크루 운영진·플랫폼 관리자만 허용';
COMMENT ON TABLE public.live_runners IS
  '라이브 트래킹 러너 — 배번(방 안에서 유일)·표시 이름·목표 페이스(초/km)·출발 오프셋(초)·색';
COMMENT ON TABLE public.live_splits IS
  '라이브 트래킹 구간 통과 기록(실측) — manual(방장·본인 직접 입력) / official(계측사 공식) / gps(향후)';
COMMENT ON TABLE public.live_cheers IS
  '라이브 트래킹 응원 피드 — 비로그인 방문자도 이름만 입력해 응원 반응(박수·불꽃·화이팅)과 한 줄 응원 등록 가능';

NOTIFY pgrst, 'reload schema';
