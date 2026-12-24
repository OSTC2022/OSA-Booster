-- =============================================================================
-- 051_web_push_and_notification_prefs.sql
-- 크루원(CrewOne) — 0원 웹 푸시(Web Push) + 알림 종류별 ON/OFF + 대회 접수 알림
--
--   1) crew_members.notification_prefs JSONB — 알림 종류별 ON/OFF (기본 모두 ON)
--        notice   : 크루 공지
--        schedule : 크루 일정·정모
--        training : 주간 훈련표
--        join     : 가입 신청·승인·거절 · 크루 개설 승인
--        social   : 팔로우한 크루원 새 글 · 댓글 · 새 팔로워
--        marathon : 대회 접수 시작 · 신청한 대회 D-7 / D-1
--        · 키가 없거나 true → ON, false → OFF (기본 '{}' = 전부 ON)
--   2) push_subscriptions — 브라우저 Web Push 구독(endpoint unique · p256dh · auth)
--   3) marathon_alert_subscriptions — 대회별 '🔔 접수 알림' 구독 (member_id, event_id unique)
--   4) notification_dispatch_log — 크론 알림 1회 발송 보장(sent_key · member_id unique)
--   5) crew_shared_marathons.registration_start_date — 접수 시작일 (기존 registration_period 에서 백필)
--
--   · 2~4 테이블 모두 RLS 전면 차단 + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   · 재실행 안전(idempotent) · 기존 데이터 변경 없음(신규 컬럼 기본값만 채움)
-- =============================================================================

-- 1) 알림 종류별 ON/OFF ----------------------------------------------------------
ALTER TABLE public.crew_members
  ADD COLUMN IF NOT EXISTS notification_prefs JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.crew_members.notification_prefs IS
  '알림 종류별 ON/OFF JSONB — {"notice","schedule","training","join","social","marathon"} · 키 없음/true=ON, false=OFF';

-- 2) 웹 푸시 구독 -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS push_subscriptions_member_idx
  ON public.push_subscriptions (member_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_subscriptions FROM anon, authenticated;

-- 3) 대회 접수 알림 구독 ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marathon_alert_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES public.crew_shared_marathons(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT marathon_alert_subscriptions_member_event_key UNIQUE (member_id, event_id)
);

CREATE INDEX IF NOT EXISTS marathon_alert_subscriptions_event_idx
  ON public.marathon_alert_subscriptions (event_id);
CREATE INDEX IF NOT EXISTS marathon_alert_subscriptions_member_idx
  ON public.marathon_alert_subscriptions (member_id);

ALTER TABLE public.marathon_alert_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.marathon_alert_subscriptions FROM anon, authenticated;

-- 4) 알림 발송 로그(중복 방지 — sent_key 로 1회 보장) -----------------------------
CREATE TABLE IF NOT EXISTS public.notification_dispatch_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  sent_key TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'marathon',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT notification_dispatch_log_member_key UNIQUE (member_id, sent_key)
);

CREATE INDEX IF NOT EXISTS notification_dispatch_log_key_idx
  ON public.notification_dispatch_log (sent_key);

ALTER TABLE public.notification_dispatch_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_dispatch_log FROM anon, authenticated;

-- 5) 대회 접수 시작일 ------------------------------------------------------------
ALTER TABLE public.crew_shared_marathons
  ADD COLUMN IF NOT EXISTS registration_start_date DATE;

COMMENT ON COLUMN public.crew_shared_marathons.registration_start_date IS
  '접수 시작일 — registration_period("2025년10월24일~2025년11월13일") 첫 날짜에서 파생 · 접수 시작 D-1/당일 알림 기준';

-- 기존 대회 백필 — registration_period 첫 날짜(YYYY년 M월 D일) → registration_start_date
DO $$
DECLARE
  r RECORD;
  m TEXT[];
  d DATE;
BEGIN
  FOR r IN
    SELECT id, registration_period
    FROM public.crew_shared_marathons
    WHERE registration_start_date IS NULL
      AND registration_period IS NOT NULL
      AND btrim(registration_period) <> ''
  LOOP
    m := regexp_match(r.registration_period, '([12][0-9]{3})\s*년\s*([0-9]{1,2})\s*월\s*([0-9]{1,2})\s*일');
    IF m IS NOT NULL THEN
      BEGIN
        d := make_date(m[1]::int, m[2]::int, m[3]::int);
        UPDATE public.crew_shared_marathons SET registration_start_date = d WHERE id = r.id;
      EXCEPTION WHEN others THEN
        NULL;
      END;
    END IF;
  END LOOP;
END $$;

COMMENT ON TABLE public.push_subscriptions IS
  '웹 푸시 구독 — endpoint UNIQUE · 404/410 만료 구독은 lib/push.ts 가 자동 삭제';
COMMENT ON TABLE public.marathon_alert_subscriptions IS
  '대회별 🔔 접수 알림 구독 — (member_id, event_id) unique';
COMMENT ON TABLE public.notification_dispatch_log IS
  '크론 알림 중복 방지 로그 — (member_id, sent_key) unique 로 1회 발송 보장';

NOTIFY pgrst, 'reload schema';
