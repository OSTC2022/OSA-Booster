-- =============================================================================
-- 033_crew_social.sql
-- 크루허브 소셜 — 프로필 카드 좋아요 · 작성자 글 알림 구독 · 인앱 알림(🔔)
--   · crew_profile_likes      : 프로필 카드 좋아요 (대상 회원 · 누른 회원 1회 unique)
--   · crew_author_subscriptions: 작성자 글 알림 구독 (작성자 · 구독자 1회 unique)
--   · crew_notifications      : 인앱 알림함 (읽음 여부 · 이동 링크 포함)
--   · RLS 전면 차단 + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   · 재실행 안전(idempotent)
-- =============================================================================

-- 1) 프로필 카드 좋아요 ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crew_profile_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  liker_member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_profile_likes_target_liker_key UNIQUE (target_member_id, liker_member_id)
);
CREATE INDEX IF NOT EXISTS crew_profile_likes_target_idx
  ON public.crew_profile_likes (target_member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_profile_likes_liker_idx
  ON public.crew_profile_likes (liker_member_id);

ALTER TABLE public.crew_profile_likes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_profile_likes FROM anon, authenticated;

-- 2) 작성자 글 알림 구독 --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crew_author_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  subscriber_member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_author_subscriptions_author_subscriber_key UNIQUE (author_member_id, subscriber_member_id)
);
CREATE INDEX IF NOT EXISTS crew_author_subscriptions_author_idx
  ON public.crew_author_subscriptions (author_member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_author_subscriptions_subscriber_idx
  ON public.crew_author_subscriptions (subscriber_member_id, created_at DESC);

ALTER TABLE public.crew_author_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_author_subscriptions FROM anon, authenticated;

-- 3) 인앱 알림함 ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crew_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  actor_member_id UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'author_post',
  title TEXT NOT NULL,
  body TEXT,
  link_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crew_notifications_member_idx
  ON public.crew_notifications (member_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_notifications_member_created_idx
  ON public.crew_notifications (member_id, created_at DESC);

ALTER TABLE public.crew_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_notifications FROM anon, authenticated;

-- 4) 작성자별 글 조회 보조 인덱스 (구독 알림 · 작성자 글 모아보기) ----------------
CREATE INDEX IF NOT EXISTS crew_posts_author_idx
  ON public.crew_posts (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_lounge_posts_author_idx
  ON public.crew_lounge_posts (author_id, created_at DESC);

COMMENT ON TABLE public.crew_profile_likes IS '프로필 카드 ❤️ 좋아요 — (target_member_id, liker_member_id) unique';
COMMENT ON TABLE public.crew_author_subscriptions IS '작성자 글 알림 구독 — (author_member_id, subscriber_member_id) unique';
COMMENT ON TABLE public.crew_notifications IS '인앱 알림함 — 작성자 새 글 등 구독 알림 · is_read 읽음 여부 · link_url 이동 경로';

NOTIFY pgrst, 'reload schema';
