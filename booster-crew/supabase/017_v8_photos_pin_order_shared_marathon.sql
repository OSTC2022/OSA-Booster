-- 크루허브 v8: 게시판 사진(최대 4장)·상단 고정 순서(pin_order)·전역 공용 마라톤 대회 일정·크루별 고정
-- 재실행 안전(idempotent)

-- ─────────────────────────────────────────────
-- 1) 게시판 사진 · 상단 고정 순서
-- ─────────────────────────────────────────────
ALTER TABLE public.crew_posts
  ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.crew_posts
  ADD COLUMN IF NOT EXISTS pin_order INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.crew_lounge_posts
  ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.crew_lounge_posts
  ADD COLUMN IF NOT EXISTS pin_order INTEGER NOT NULL DEFAULT 0;

-- 기존 고정 글은 생성 순서대로 순번을 매겨 둔다
WITH ranked AS (
  SELECT id, row_number() OVER (ORDER BY created_at ASC, id ASC) AS rn
  FROM public.crew_posts
  WHERE pinned = true AND pin_order = 0
)
UPDATE public.crew_posts p
SET pin_order = ranked.rn
FROM ranked
WHERE p.id = ranked.id;

WITH ranked AS (
  SELECT id, row_number() OVER (ORDER BY created_at ASC, id ASC) AS rn
  FROM public.crew_lounge_posts
  WHERE pinned = true AND pin_order = 0
)
UPDATE public.crew_lounge_posts p
SET pin_order = ranked.rn
FROM ranked
WHERE p.id = ranked.id;

-- ─────────────────────────────────────────────
-- 2) 전역 공용 마라톤 대회 일정 (원스텝 자동 동기화 이식)
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.crew_shared_marathons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key TEXT,
  catalog_key TEXT,
  title TEXT NOT NULL DEFAULT '',
  event_date DATE NOT NULL,
  location_label TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  registration_url TEXT,
  registration_end_date DATE,
  registration_period TEXT,
  distances TEXT[] NOT NULL DEFAULT '{}'::text[],
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'unknown',
  homepage_url TEXT,
  detail_url TEXT,
  organizer TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  is_manual BOOLEAN NOT NULL DEFAULT false,
  is_hidden BOOLEAN NOT NULL DEFAULT false,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  custom_labels JSONB NOT NULL DEFAULT '[]'::jsonb,
  registration_open BOOLEAN NOT NULL DEFAULT false,
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'crew_shared_marathons_status_check'
  ) THEN
    ALTER TABLE public.crew_shared_marathons
      ADD CONSTRAINT crew_shared_marathons_status_check
      CHECK (status IN ('open', 'closed', 'cancelled', 'unknown'));
  END IF;
END $$;

UPDATE public.crew_shared_marathons
SET source_key = NULL
WHERE source_key IS NOT NULL AND length(trim(source_key)) = 0;

CREATE UNIQUE INDEX IF NOT EXISTS crew_shared_marathons_source_key_uq
  ON public.crew_shared_marathons (source_key);
CREATE INDEX IF NOT EXISTS crew_shared_marathons_event_date_idx
  ON public.crew_shared_marathons (event_date);
CREATE INDEX IF NOT EXISTS crew_shared_marathons_status_idx
  ON public.crew_shared_marathons (status);

-- 전역 공용 대회 참가 신청 (회원 1명이 대회별 종목 선택)
CREATE TABLE IF NOT EXISTS public.crew_shared_marathon_signups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.crew_shared_marathons(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  distances TEXT[] NOT NULL DEFAULT '{}'::text[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, member_id)
);

CREATE INDEX IF NOT EXISTS crew_shared_marathon_signups_event_idx
  ON public.crew_shared_marathon_signups (event_id);
CREATE INDEX IF NOT EXISTS crew_shared_marathon_signups_member_idx
  ON public.crew_shared_marathon_signups (member_id);

-- 크루별 상단 고정 대회 (크루장·운영진만)
CREATE TABLE IF NOT EXISTS public.crew_pinned_marathons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES public.crew_shared_marathons(id) ON DELETE CASCADE,
  pinned_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (crew_id, event_id)
);

CREATE INDEX IF NOT EXISTS crew_pinned_marathons_crew_idx
  ON public.crew_pinned_marathons (crew_id);

-- 기존 원스텝 동기화 일정(center_marathon_events)을 전역 공용 일정에 즉시 시드
INSERT INTO public.crew_shared_marathons (
  source_key, catalog_key, title, event_date, location_label, region,
  registration_url, registration_end_date, registration_period, distances,
  notes, status, homepage_url, detail_url, organizer, latitude, longitude,
  is_manual, is_hidden, is_featured, is_pinned, custom_labels, registration_open,
  synced_at, created_at, updated_at
)
SELECT
  NULLIF(trim(c.source_key), ''),
  c.catalog_key,
  c.title,
  c.event_date,
  COALESCE(c.location_label, ''),
  COALESCE(c.region, ''),
  c.registration_url,
  c.registration_end_date,
  c.registration_period,
  COALESCE(c.distances, '{}'::text[]),
  COALESCE(c.notes, ''),
  CASE WHEN c.status IN ('open','closed','cancelled','unknown') THEN c.status ELSE 'unknown' END,
  c.homepage_url,
  c.detail_url,
  c.organizer,
  c.latitude,
  c.longitude,
  COALESCE(c.is_manual, false),
  false,
  COALESCE(c.is_featured, false),
  COALESCE(c.is_pinned, false),
  COALESCE(c.custom_labels, '[]'::jsonb),
  COALESCE(c.registration_open, false),
  c.synced_at,
  now(),
  now()
FROM public.center_marathon_events c
WHERE COALESCE(c.is_hidden, false) = false
ON CONFLICT (source_key) DO NOTHING;

-- RLS: 앱 서버(service role)만 접근 (기존 crew_* 테이블과 동일)
ALTER TABLE public.crew_shared_marathons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_shared_marathon_signups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_pinned_marathons ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.crew_shared_marathons FROM anon, authenticated;
REVOKE ALL ON public.crew_shared_marathon_signups FROM anon, authenticated;
REVOKE ALL ON public.crew_pinned_marathons FROM anon, authenticated;

-- ─────────────────────────────────────────────
-- 3) 게시판 사진 저장용 스토리지 버킷 (공개 읽기 전용, 업로드는 서버 service role)
-- ─────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'crew-media',
  'crew-media',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/webp', 'image/png']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

NOTIFY pgrst, 'reload schema';
