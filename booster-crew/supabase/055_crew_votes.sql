-- =============================================================================
-- 055_crew_votes.sql
-- 크루원(CrewOne) — 크루방 투표 기능 (크루방 🗳️ 투표 탭)
--   1) crew_votes : 투표(질문)
--      · title         질문(1~120자)
--      · description   설명(선택, 300자)
--      · allow_multiple 복수 선택 허용 여부(기본 false = 1개만)
--      · closes_at     마감 시각(선택 · 지나면 자동 마감)
--      · closed_at     수동 마감 시각(작성자·크루장·운영진이 마감/다시 열기)
--   2) crew_vote_options : 선택지(2~10개, position 순서)
--   3) crew_vote_responses : 크루원 1명의 선택(복수 선택 허용 시 여러 행 · (vote_id, option_id, member_id) 유니크)
--   4) 쓰기·조회는 모두 서버 API(/api/crew/votes ...)에서 로그인 세션 + 해당 크루 승인 크루원 검증 후 수행
--   5) RLS: 전면 차단(정책 없음) + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   · 재실행 안전(idempotent) · 기존 테이블/데이터 변경 없음
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.crew_votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  created_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  allow_multiple BOOLEAN NOT NULL DEFAULT false,
  closes_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_votes_title_len_check CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  CONSTRAINT crew_votes_description_len_check CHECK (description IS NULL OR char_length(description) <= 300)
);

CREATE INDEX IF NOT EXISTS crew_votes_crew_created_idx
  ON public.crew_votes (crew_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.crew_vote_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vote_id UUID NOT NULL REFERENCES public.crew_votes(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_vote_options_label_len_check CHECK (char_length(btrim(label)) BETWEEN 1 AND 80)
);

CREATE INDEX IF NOT EXISTS crew_vote_options_vote_idx
  ON public.crew_vote_options (vote_id, position, created_at);

CREATE TABLE IF NOT EXISTS public.crew_vote_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vote_id UUID NOT NULL REFERENCES public.crew_votes(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES public.crew_vote_options(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_vote_responses_unique UNIQUE (vote_id, option_id, member_id)
);

CREATE INDEX IF NOT EXISTS crew_vote_responses_vote_member_idx
  ON public.crew_vote_responses (vote_id, member_id);

ALTER TABLE public.crew_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_vote_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_vote_responses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.crew_votes FROM anon, authenticated;
REVOKE ALL ON public.crew_vote_options FROM anon, authenticated;
REVOKE ALL ON public.crew_vote_responses FROM anon, authenticated;

COMMENT ON TABLE public.crew_votes IS
  '크루방 투표(질문) — 복수 선택 허용·마감 시각·수동 마감. 쓰기는 서버 API 에서 해당 크루 승인 크루원만';
COMMENT ON TABLE public.crew_vote_options IS
  '크루방 투표 선택지(2~10개) — position 순서로 표시';
COMMENT ON TABLE public.crew_vote_responses IS
  '크루방 투표 응답 — 크루원 1명당 선택지별 1행(복수 선택 허용 시 여러 행)';

NOTIFY pgrst, 'reload schema';
