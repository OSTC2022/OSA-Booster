-- =============================================================================
-- 054_crew_calendar_shares.sql
-- 크루원(CrewOne) — 크루방 캘린더 공개 공유 링크 (로그인 없이 보기)
--   1) crew_calendar_shares : 크루당 1개의 공유 토큰(추측 불가능한 난수)
--      · token      TEXT UNIQUE  — 공개 주소 /cal/{token}
--      · creep 당 1행(crew_id UNIQUE) — 크루장·운영진이 링크 복사(없으면 생성) / 공유 끄기(행 삭제)
--   2) 공개 조회는 앱 서버(service role)가 토큰으로 크루를 찾아
--      크루 일정(제목·종류·날짜·시간·장소·메모·반복·정기런) + 정기런만 골라서 내려 준다
--      — 작성자 이름·크루원 이름·대회 참가자 명단·개인정보는 절대 포함하지 않는다
--   3) RLS: 전면 차단(정책 없음) + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   · 재실행 안전(idempotent) · 기존 테이블/데이터 변경 없음
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.crew_calendar_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  created_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_calendar_shares_crew_key UNIQUE (crew_id),
  CONSTRAINT crew_calendar_shares_token_key UNIQUE (token),
  CONSTRAINT crew_calendar_shares_token_len_check CHECK (char_length(token) BETWEEN 16 AND 80)
);

ALTER TABLE public.crew_calendar_shares ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_calendar_shares FROM anon, authenticated;

COMMENT ON TABLE public.crew_calendar_shares IS
  '크루방 캘린더 공개 공유 링크 토큰 — /cal/{token} 로 로그인 없이 크루 일정·정기런 열람(크루원 개인정보 제외)';
COMMENT ON COLUMN public.crew_calendar_shares.token IS
  '공개 공유 토큰(추측 불가능한 난수) — 크루장·운영진이 링크 복사 시 생성, 공유 끄기 시 행 삭제';

NOTIFY pgrst, 'reload schema';
