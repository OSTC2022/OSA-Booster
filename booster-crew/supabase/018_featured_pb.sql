-- 크루허브 v8: 회원 대표 PB(featured_pb) 컬럼 — 5K / 10K / Half / Full 중 메인에 표시할 1개
ALTER TABLE public.crew_members
  ADD COLUMN IF NOT EXISTS featured_pb TEXT NOT NULL DEFAULT 'full';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'crew_members_featured_pb_check'
  ) THEN
    ALTER TABLE public.crew_members
      ADD CONSTRAINT crew_members_featured_pb_check
      CHECK (featured_pb IN ('5k', '10k', 'half', 'full'));
  END IF;
END $$;

-- 기존 회원: 입력된 PB 중 대표 기록이 없으면 가장 긴 종목을 기본 대표로 맞춰 둔다
UPDATE public.crew_members
SET featured_pb = CASE
  WHEN COALESCE(trim(pb_full), '') <> '' THEN 'full'
  WHEN COALESCE(trim(pb_half), '') <> '' THEN 'half'
  WHEN COALESCE(trim(pb_10k), '') <> '' THEN '10k'
  WHEN COALESCE(trim(pb_5k), '') <> '' THEN '5k'
  ELSE 'full'
END
WHERE featured_pb IS NULL OR featured_pb = 'full';

COMMENT ON COLUMN public.crew_members.featured_pb IS '대표 PB 종목 (5k | 10k | half | full) — 내 카드·공개 프로필 상단에 크게 표시';
NOTIFY pgrst, 'reload schema';
