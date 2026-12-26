-- =============================================================================
-- 059_member_shoes.sql
-- 크루원 「👟 내 신발장」 — 러닝화 로테이션 · 스펙(오픈 데이터) · 수명 게이지 · 기본 신발 자동 누적
--
--   1) crew_member_shoes : 회원별 러닝화
--      · catalog_id  — public/data/running-shoes-catalog.json 의 신발 id (직접 입력이면 NULL)
--      · brand, model, nickname, category
--      · weight_g, drop_mm, stack_heel_mm, stack_forefoot_mm, plate, foam  (스펙 — 수정 가능)
--      · initial_km  — 등록 전 이미 뛴 거리(km)
--      · target_km   — 적정 수명(km). 카테고리별 자동 지정(레이싱 400·템포 500·트레일 600·데일리/맥스쿠션 700·기타 600), 수정 가능
--      · is_default  — 회원당 활성 1켤레만 true (유니크 부분 인덱스)
--      · status      — 'active' | 'retired'
--   2) crew_mileage_logs.shoe_id UUID NULL REFERENCES crew_member_shoes(id) ON DELETE SET NULL
--      — 각 러닝 기록에 착용한 신발. 누적 거리 = initial_km + 연결된 기록의 distance_km 합계(원거리 100%)
--   3) 트리거
--      · crew_member_shoes_before_write  — 이름 trim · 은퇴 시 기본 해제 · 기본 변경 시 다른 신발 기본 해제
--      · crew_mileage_logs_shoe_bind     — INSERT 시 shoe_id 가 비어 있으면 회원의 기본 신발을 자동 연결
--                                          (수동 기록 · 가민 웹훅 팬아웃 · 순토/코로스 웹훅 모두 같은 트리거를 탄다)
--                                          UPDATE 로 shoe_id = NULL 을 직접 저장하면 그대로 NULL 유지(미지정)
--                                        — shoe_id 는 반드시 같은 회원의 신발이어야 함
--   4) RLS: 전면 차단(정책 없음) + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   5) 재실행 안전(idempotent) · 기존 테이블/데이터 변경 없음(새 테이블 + nullable 컬럼 추가만)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.crew_member_shoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  catalog_id TEXT,
  brand TEXT,
  model TEXT NOT NULL,
  nickname TEXT,
  category TEXT,
  weight_g NUMERIC(6, 1),
  drop_mm NUMERIC(4, 1),
  stack_heel_mm NUMERIC(5, 1),
  stack_forefoot_mm NUMERIC(5, 1),
  plate TEXT,
  foam TEXT,
  initial_km NUMERIC(8, 2) NOT NULL DEFAULT 0,
  target_km NUMERIC(8, 2) NOT NULL DEFAULT 600,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active',
  purchased_at DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_member_shoes_model_check CHECK (char_length(btrim(model)) > 0),
  CONSTRAINT crew_member_shoes_target_km_check CHECK (target_km > 0),
  CONSTRAINT crew_member_shoes_initial_km_check CHECK (initial_km >= 0),
  CONSTRAINT crew_member_shoes_status_check CHECK (status IN ('active', 'retired'))
);

CREATE INDEX IF NOT EXISTS crew_member_shoes_member_idx
  ON public.crew_member_shoes (member_id, status, is_default DESC, created_at DESC);

-- 회원당 기본 신발은 1켤레만 (은퇴한 신발은 is_default = false 로 강제)
CREATE UNIQUE INDEX IF NOT EXISTS crew_member_shoes_one_default_idx
  ON public.crew_member_shoes (member_id)
  WHERE is_default;

CREATE OR REPLACE FUNCTION public.crew_member_shoes_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.model := btrim(NEW.model);
  NEW.brand := NULLIF(btrim(COALESCE(NEW.brand, '')), '');
  NEW.nickname := NULLIF(btrim(COALESCE(NEW.nickname, '')), '');
  NEW.catalog_id := NULLIF(btrim(COALESCE(NEW.catalog_id, '')), '');
  NEW.foam := NULLIF(btrim(COALESCE(NEW.foam, '')), '');
  NEW.notes := NULLIF(btrim(COALESCE(NEW.notes, '')), '');
  NEW.updated_at := now();

  IF NEW.status = 'retired' THEN
    NEW.is_default := FALSE;
  END IF;

  IF NEW.is_default THEN
    UPDATE public.crew_member_shoes
       SET is_default = FALSE
     WHERE member_id = NEW.member_id
       AND id IS DISTINCT FROM NEW.id
       AND is_default;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS crew_member_shoes_before_write ON public.crew_member_shoes;
CREATE TRIGGER crew_member_shoes_before_write
  BEFORE INSERT OR UPDATE ON public.crew_member_shoes
  FOR EACH ROW
  EXECUTE FUNCTION public.crew_member_shoes_before_write();

-- 각 러닝 기록에 착용한 신발
ALTER TABLE public.crew_mileage_logs
  ADD COLUMN IF NOT EXISTS shoe_id UUID REFERENCES public.crew_member_shoes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS crew_mileage_logs_shoe_id_idx
  ON public.crew_mileage_logs (shoe_id)
  WHERE shoe_id IS NOT NULL;

-- INSERT 시 기본 신발 자동 연결 + 같은 회원의 신발인지 검증
--  · 가민 웹훅 팬아웃(원스텝 브릿지가 crew_mileage_logs 에 직접 insert) · 순토/코로스 웹훅 · 수동 기록 모두 이 트리거를 탄다.
CREATE OR REPLACE FUNCTION public.crew_mileage_logs_shoe_bind()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_default_shoe UUID;
BEGIN
  IF NEW.shoe_id IS NULL AND TG_OP = 'INSERT' AND NEW.member_id IS NOT NULL THEN
    SELECT s.id
      INTO v_default_shoe
      FROM public.crew_member_shoes s
     WHERE s.member_id = NEW.member_id
       AND s.is_default = TRUE
       AND s.status = 'active'
     LIMIT 1;
    NEW.shoe_id := v_default_shoe;
  END IF;

  IF NEW.shoe_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
        FROM public.crew_member_shoes s
       WHERE s.id = NEW.shoe_id
         AND s.member_id = NEW.member_id
    ) THEN
      RAISE EXCEPTION 'shoe_id must belong to the same member';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS crew_mileage_logs_shoe_bind ON public.crew_mileage_logs;
CREATE TRIGGER crew_mileage_logs_shoe_bind
  BEFORE INSERT OR UPDATE OF shoe_id, member_id ON public.crew_mileage_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.crew_mileage_logs_shoe_bind();

ALTER TABLE public.crew_member_shoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_member_shoes FROM anon, authenticated;

COMMENT ON TABLE public.crew_member_shoes IS
  '크루원 내 신발장 — 회원별 러닝화. 누적 거리 = initial_km + 연결된 crew_mileage_logs.distance_km 합계(원거리 100%)';
COMMENT ON COLUMN public.crew_member_shoes.catalog_id IS
  '러닝화 카탈로그(public/data/running-shoes-catalog.json) id — 직접 입력이면 NULL';
COMMENT ON COLUMN public.crew_member_shoes.target_km IS
  '적정 수명(km) — 카테고리별 자동 지정(레이싱 400·템포 500·트레일 600·데일리/맥스쿠션 700·기타 600), 사용자 수정 가능';
COMMENT ON COLUMN public.crew_member_shoes.is_default IS
  '기본 신발 여부 — 회원당 1켤레(유니크 인덱스). 새 기록·가민 웹훅 기록은 이 신발에 자동 누적';
COMMENT ON COLUMN public.crew_member_shoes.status IS
  'active = 사용 중 / retired = 은퇴';
COMMENT ON COLUMN public.crew_mileage_logs.shoe_id IS
  '이 기록에 착용한 러닝화(crew_member_shoes.id). 미지정이면 NULL — INSERT 시 NULL 이면 회원 기본 신발 자동 연결';

NOTIFY pgrst, 'reload schema';
