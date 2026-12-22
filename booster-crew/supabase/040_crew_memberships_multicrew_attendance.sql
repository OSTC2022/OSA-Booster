-- =============================================================================
-- 040_crew_memberships_multicrew_attendance.sql
-- 크루원(CrewOne) — 다중 크루(최대 2개) · 대항전 대표 크루 1개 제한 · 출석체크 탭
--
--   1) crew_memberships : 회원(member_id) ↔ 크루(crew_id) 다대다 조인 테이블
--      · crew_members.crew_id / crew_role / team_id / join_status 는 기존처럼 '주 크루(primary)' 기준 유지
--      · is_primary            : 주 크루 1개 (회원당 true 1행)
--      · is_competition_crew   : 대항전·챌린지 실적이 집계되는 대표 크루 1개 (회원당 true 1행)
--      · UNIQUE(member_id, crew_id)
--      · 기존 승인/대기 크루 소속 전원 자동 백필
--   2) 최대 2개 크루 제한 트리거 (INSERT 시 count >= 2 → CREW_LIMIT_REACHED)
--   3) crew_members 변경 → crew_memberships 자동 동기화 트리거
--      (신규 가입 INSERT, 역할/팀/상태 UPDATE, 레거시 crew_id 이동)
--   4) crews.room_tab_order 기본값에 attendance(출석체크) 추가 — 기존 배열은 앱 정규화가 멤버 바로 뒤에 삽입
--   · RLS 전면 차단 + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   · 재실행 안전(idempotent)
-- =============================================================================

-- 1) crew_memberships -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crew_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  team_id UUID REFERENCES public.crew_teams(id) ON DELETE SET NULL,
  join_status TEXT NOT NULL DEFAULT 'approved',
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  is_competition_crew BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_memberships_member_crew_key UNIQUE (member_id, crew_id)
);

CREATE INDEX IF NOT EXISTS crew_memberships_member_idx
  ON public.crew_memberships (member_id);
CREATE INDEX IF NOT EXISTS crew_memberships_crew_status_idx
  ON public.crew_memberships (crew_id, join_status);
CREATE UNIQUE INDEX IF NOT EXISTS crew_memberships_one_primary_idx
  ON public.crew_memberships (member_id) WHERE is_primary;
CREATE UNIQUE INDEX IF NOT EXISTS crew_memberships_one_competition_idx
  ON public.crew_memberships (member_id) WHERE is_competition_crew;

ALTER TABLE public.crew_memberships ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_memberships FROM anon, authenticated;

-- 2) 기존 크루 소속 전원 백필 (주 크루 = crew_members.crew_id, 승인 회원은 대항전 대표 크루로) ----
INSERT INTO public.crew_memberships (member_id, crew_id, role, team_id, join_status, is_primary, is_competition_crew, joined_at, created_at, updated_at)
SELECT
  cm.id,
  cm.crew_id,
  COALESCE(cm.crew_role, 'member'),
  cm.team_id,
  COALESCE(cm.join_status, 'approved'),
  TRUE,
  (COALESCE(cm.join_status, 'approved') = 'approved')
    AND NOT EXISTS (
      SELECT 1 FROM public.crew_memberships x
      WHERE x.member_id = cm.id AND x.is_competition_crew
    ),
  COALESCE(cm.created_at, now()),
  now(),
  now()
FROM public.crew_members cm
WHERE cm.crew_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.crew_memberships m WHERE m.member_id = cm.id
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.crew_memberships m2 WHERE m2.member_id = cm.id AND m2.crew_id = cm.crew_id
  )
ON CONFLICT (member_id, crew_id) DO NOTHING;

-- 3) 최대 2개 크루 제한 트리거 ---------------------------------------------------
CREATE OR REPLACE FUNCTION public.crew_memberships_enforce_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_count INTEGER;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT COUNT(*) INTO v_count
      FROM public.crew_memberships
     WHERE member_id = NEW.member_id;
    IF v_count >= 2 THEN
      RAISE EXCEPTION 'CREW_LIMIT_REACHED';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS crew_memberships_limit_trg ON public.crew_memberships;
CREATE TRIGGER crew_memberships_limit_trg
  BEFORE INSERT ON public.crew_memberships
  FOR EACH ROW EXECUTE FUNCTION public.crew_memberships_enforce_limit();

-- 4) crew_members → crew_memberships 자동 동기화 트리거 --------------------------
CREATE OR REPLACE FUNCTION public.crew_members_sync_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_has_primary BOOLEAN;
  v_has_comp BOOLEAN;
  v_status TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.crew_id IS NOT NULL THEN
      SELECT EXISTS (SELECT 1 FROM public.crew_memberships WHERE member_id = NEW.id AND is_primary) INTO v_has_primary;
      SELECT EXISTS (SELECT 1 FROM public.crew_memberships WHERE member_id = NEW.id AND is_competition_crew) INTO v_has_comp;
      v_status := COALESCE(NEW.join_status, 'approved');
      INSERT INTO public.crew_memberships
        (member_id, crew_id, role, team_id, join_status, is_primary, is_competition_crew, joined_at, created_at, updated_at)
      VALUES
        (NEW.id, NEW.crew_id, COALESCE(NEW.crew_role, 'member'), NEW.team_id, v_status,
         NOT v_has_primary,
         (v_status = 'approved') AND NOT v_has_comp,
         now(), now(), now())
      ON CONFLICT (member_id, crew_id) DO UPDATE
        SET role = EXCLUDED.role,
            team_id = EXCLUDED.team_id,
            join_status = EXCLUDED.join_status,
            updated_at = now();
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  IF NEW.crew_id IS DISTINCT FROM OLD.crew_id THEN
    IF OLD.crew_id IS NOT NULL THEN
      DELETE FROM public.crew_memberships
       WHERE member_id = NEW.id AND crew_id = OLD.crew_id AND is_primary;
    END IF;
    IF NEW.crew_id IS NOT NULL THEN
      SELECT EXISTS (SELECT 1 FROM public.crew_memberships WHERE member_id = NEW.id AND is_primary) INTO v_has_primary;
      SELECT EXISTS (SELECT 1 FROM public.crew_memberships WHERE member_id = NEW.id AND is_competition_crew) INTO v_has_comp;
      v_status := COALESCE(NEW.join_status, 'approved');
      INSERT INTO public.crew_memberships
        (member_id, crew_id, role, team_id, join_status, is_primary, is_competition_crew, joined_at, created_at, updated_at)
      VALUES
        (NEW.id, NEW.crew_id, COALESCE(NEW.crew_role, 'member'), NEW.team_id, v_status,
         NOT v_has_primary,
         (v_status = 'approved') AND NOT v_has_comp,
         now(), now(), now())
      ON CONFLICT (member_id, crew_id) DO UPDATE
        SET role = EXCLUDED.role,
            team_id = EXCLUDED.team_id,
            join_status = EXCLUDED.join_status,
            updated_at = now();
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.crew_id IS NOT NULL THEN
    UPDATE public.crew_memberships
       SET role = COALESCE(NEW.crew_role, 'member'),
           team_id = NEW.team_id,
           join_status = COALESCE(NEW.join_status, 'approved'),
           updated_at = now()
     WHERE member_id = NEW.id AND crew_id = NEW.crew_id;
    -- 승인 대기 → 승인 전환 시, 대항전 대표 크루가 아직 없으면 이 크루를 대표 크루로 자동 지정
    IF COALESCE(NEW.join_status, 'approved') = 'approved'
       AND NOT EXISTS (
         SELECT 1 FROM public.crew_memberships
          WHERE member_id = NEW.id AND is_competition_crew
       ) THEN
      UPDATE public.crew_memberships
         SET is_competition_crew = TRUE, updated_at = now()
       WHERE member_id = NEW.id AND crew_id = NEW.crew_id AND join_status = 'approved';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS crew_members_sync_membership_trg ON public.crew_members;
CREATE TRIGGER crew_members_sync_membership_trg
  AFTER INSERT OR UPDATE OF crew_id, crew_role, team_id, join_status ON public.crew_members
  FOR EACH ROW EXECUTE FUNCTION public.crew_members_sync_membership();

-- 5) 크루방 탭 기본 순서에 출석체크(attendance) 추가 --------------------------------
ALTER TABLE public.crews
  ALTER COLUMN room_tab_order SET DEFAULT '["ranking","board","training","marathon","challenge","members","attendance"]'::jsonb;

COMMENT ON TABLE public.crew_memberships IS '크루원 ↔ 크루 다대다 소속 (최대 2개) · is_primary=주 크루 1개, is_competition_crew=대항전·챌린지 집계 대표 크루 1개';
COMMENT ON COLUMN public.crew_memberships.is_primary IS '주 크루(primary) — crew_members.crew_id/crew_role/team_id/join_status 와 동기화되는 1개 크루';
COMMENT ON COLUMN public.crew_memberships.is_competition_crew IS '대항전·챌린지 실적 집계 대표 크루 — 회원당 true 1개만 허용(이중 집계 방지)';
COMMENT ON COLUMN public.crews.room_tab_order IS '크루방 상단 탭 순서 JSON 배열 — ranking, board, training, marathon, challenge, members, attendance';

NOTIFY pgrst, 'reload schema';
