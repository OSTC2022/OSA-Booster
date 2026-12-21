-- =============================================================================
-- 023_admin_sidebar_official_ranking_shop.sql
-- 크루허브 2차 업그레이드 3종
--   1) 운영자 사이드바: 대항전 순위 제외/조정(crew_battle_adjustments) + 시즌 경품 배너 컬럼
--   2) 공식기록 개인 랭킹(crew_official_records)
--   3) 크루허브 스토어(crew_shop_products) + 쿠폰 발급 조건 설정(crew_site_settings)
--   · 재실행 안전(idempotent) · RLS ON + 정책 없음 + anon/authenticated REVOKE (서버 service role 전용)
-- =============================================================================

-- 1) 시즌 경품·보상 배너 (대항전 /board 상단 자동 표시)
ALTER TABLE public.crew_seasons ADD COLUMN IF NOT EXISTS prize_badge TEXT;
ALTER TABLE public.crew_seasons ADD COLUMN IF NOT EXISTS prize_title TEXT;
ALTER TABLE public.crew_seasons ADD COLUMN IF NOT EXISTS prize_body TEXT;

-- 2) 대항전 크루 순위 제외(숨김) / 순위 조정
CREATE TABLE IF NOT EXISTS public.crew_battle_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id UUID NOT NULL REFERENCES public.crew_seasons(id) ON DELETE CASCADE,
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  rank_override INTEGER CHECK (rank_override IS NULL OR rank_override >= 1),
  note TEXT,
  updated_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_battle_adjustments_season_crew_key UNIQUE (season_id, crew_id)
);
CREATE INDEX IF NOT EXISTS crew_battle_adjustments_season_idx
  ON public.crew_battle_adjustments (season_id);

-- 3) 공식기록 개인 랭킹 — 공식 마라톤 대회 기록 (풀·하프·10K·5K)
CREATE TABLE IF NOT EXISTS public.crew_official_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.crew_members(id) ON DELETE CASCADE,
  crew_id UUID NOT NULL REFERENCES public.crews(id) ON DELETE CASCADE,
  distance TEXT NOT NULL CHECK (distance IN ('full', 'half', '10k', '5k')),
  record_seconds INTEGER NOT NULL CHECK (record_seconds > 0 AND record_seconds < 86400),
  race_name TEXT NOT NULL,
  race_date DATE,
  proof_url TEXT,
  -- 등록 시점(KST) 연령대 스냅샷 — 화면 필터는 생년월일로 실시간 계산, 이 값은 이력 보존용
  age_group TEXT CHECK (age_group IS NULL OR age_group IN ('10s', '20s', '30s', '40s', '50plus', 'under10')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deleted')),
  delete_reason TEXT,
  deleted_by UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crew_official_records_rank_idx
  ON public.crew_official_records (distance, record_seconds) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS crew_official_records_member_idx
  ON public.crew_official_records (member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_official_records_status_idx
  ON public.crew_official_records (status, created_at DESC);

-- 4) 크루허브 스토어 상품
CREATE TABLE IF NOT EXISTS public.crew_shop_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  brand TEXT,
  category TEXT NOT NULL DEFAULT 'gear',
  summary TEXT,
  description TEXT,
  price_text TEXT,
  image_url TEXT,
  emoji TEXT,
  purchase_url TEXT,
  purchase_label TEXT,
  -- 크루허브 제휴·할인 특전 상품 여부
  is_partner BOOLEAN NOT NULL DEFAULT FALSE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  -- 할인 쿠폰: 10% 또는 20%, 발급 대상 조건, 전용 코드(비우면 사이트 설정의 기본 코드 사용)
  coupon_rate INTEGER CHECK (coupon_rate IS NULL OR coupon_rate IN (10, 20)),
  coupon_condition TEXT CHECK (coupon_condition IS NULL OR coupon_condition IN ('top_crew', 'active_member', 'all')),
  coupon_code TEXT,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crew_shop_products_order_idx
  ON public.crew_shop_products (is_hidden, is_partner DESC, sort_order ASC, created_at ASC);

-- 5) 사이트 설정 (쿠폰 발급 조건 등) — key/value JSON
CREATE TABLE IF NOT EXISTS public.crew_site_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: 서버(service role)만 접근
ALTER TABLE public.crew_battle_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_official_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_shop_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_site_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.crew_battle_adjustments FROM anon, authenticated;
REVOKE ALL ON public.crew_official_records FROM anon, authenticated;
REVOKE ALL ON public.crew_shop_products FROM anon, authenticated;
REVOKE ALL ON public.crew_site_settings FROM anon, authenticated;

-- 기본 쿠폰 규칙 (없을 때만)
INSERT INTO public.crew_site_settings (key, value)
VALUES (
  'shop_coupon_rules',
  '{"enabled":true,"topCrewCount":3,"topCrewRate":20,"topCrewCode":"CREWHUB20","activeKm":30,"activeDays":30,"activeRate":10,"activeCode":"CREWHUB10"}'::jsonb
)
ON CONFLICT (key) DO NOTHING;

-- 초기 스토어 상품 (테이블이 비어 있을 때만 1회 시드)
INSERT INTO public.crew_shop_products
  (name, brand, category, summary, description, price_text, emoji, purchase_url, purchase_label, is_partner, is_featured, coupon_rate, coupon_condition, sort_order)
SELECT v.name, v.brand, v.category, v.summary, v.description, v.price_text, v.emoji, v.purchase_url, v.purchase_label,
       v.is_partner, v.is_featured, v.coupon_rate, v.coupon_condition, v.sort_order
FROM (VALUES
  (
    '크루허브 셀렉트 · 러닝 양말 3켤레 세트', 'CrewHub Select', 'socks',
    '발목 쿠션 · 땀 배출 소재',
    '5km 이상 꾸준히 달리는 분께 권하는 데일리 러닝 양말. 발이 양말 안에서 미끄러지지 않게 잡아 줍니다.',
    '쿠폰 코드 적용 가능', '🧦',
    'https://www.coupang.com/np/search?q=%EB%9F%AC%EB%8B%9D+%EC%96%91%EB%A7%90', '구매하기',
    TRUE, TRUE, 20, 'top_crew', 10
  ),
  (
    '러너스 보급팩 · 에너지젤 6포', 'CrewHub Select', 'nutrition',
    '하프·풀코스 보급용 탄수화물 젤',
    '45분 이상 달릴 때 챙기기 좋은 보급팩. 대회 전 미리 먹어 보고 맞는 제품으로 정해 두세요.',
    '쿠폰 코드 적용 가능', '⚡',
    'https://www.coupang.com/np/search?q=%EB%9F%AC%EB%8B%9D+%EC%97%90%EB%84%88%EC%A7%80%EC%A0%A4', '구매하기',
    TRUE, TRUE, 10, 'active_member', 20
  ),
  (
    '민자형 EVA 폼롤러 60cm', 'CrewHub Select', 'recovery',
    '돌기 없는 민자형 · 매일 굴리는 회복 루틴',
    '압력이 고르게 퍼져 아프지 않고, 하루 5분 허벅지·종아리 회복에 부담 없이 쓰는 폼롤러입니다.',
    '쿠폰 코드 적용 가능', '🧘',
    'https://www.coupang.com/np/search?q=EVA+%ED%8F%BC%EB%A1%A4%EB%9F%AC', '구매하기',
    TRUE, FALSE, 10, 'active_member', 30
  ),
  (
    '노플립 러닝 벨트 · 암밴드 세트', 'CrewHub Select', 'accessory',
    '흔들림 적은 허리 벨트 + 짧은 러닝용 암밴드',
    '손에 휴대폰을 들지 않아야 팔과 어깨가 편해집니다. 젤 몇 개와 차키까지 챙기기 좋은 구성입니다.',
    '쿠폰 코드 적용 가능', '🎒',
    'https://www.coupang.com/np/search?q=%EB%9F%AC%EB%8B%9D+%EB%B2%A8%ED%8A%B8', '구매하기',
    TRUE, FALSE, 20, 'top_crew', 40
  ),
  (
    '한파 대비 러닝 장갑 · 귀도리 세트', 'CrewHub Select', 'apparel',
    '12월~2월 아침 러닝 필수품',
    '겨울 아침 손끝과 귀가 시릴 때 가장 먼저 챙기는 기본 세트입니다.',
    '쿠폰 코드 적용 가능', '🧤',
    'https://www.coupang.com/np/search?q=%EA%B2%A8%EC%9A%B8+%EB%9F%AC%EB%8B%9D+%EC%9E%A5%EA%B0%91', '구매하기',
    TRUE, FALSE, 10, 'active_member', 50
  ),
  (
    '입문~데일리 러닝화', '러너스 픽', 'shoes',
    '쿠션과 안정감의 균형',
    '처음 시작하는 분부터 매일 5~10km를 달리는 분까지 무난한 데일리 러닝화 셀렉션입니다.',
    NULL, '👟',
    'https://www.coupang.com/np/search?q=%EB%9F%AC%EB%8B%9D%ED%99%94', '쿠팡에서 보기',
    FALSE, TRUE, NULL, NULL, 110
  ),
  (
    '러닝 전용 양말 (발목 쿠션)', '러너스 픽', 'socks',
    '물집 방지 · 땀 배출 소재',
    '신발보다 먼저 바꿔야 할 게 양말인 경우가 많습니다. 발목을 덮는 길이가 무난합니다.',
    NULL, '🧦',
    'https://www.coupang.com/np/search?q=%EB%9F%AC%EB%8B%9D+%EC%96%91%EB%A7%90', '쿠팡에서 보기',
    FALSE, FALSE, NULL, NULL, 120
  ),
  (
    '러닝 캡 · 바이저', '러너스 픽', 'accessory',
    '햇빛 차단 · 가벼운 착용감',
    '한낮 햇빛이 강한 날 눈부심을 줄여 주는 가벼운 러닝 캡입니다.',
    NULL, '🧢',
    'https://www.coupang.com/np/search?q=%EB%9F%AC%EB%8B%9D+%EC%BA%A1', '쿠팡에서 보기',
    FALSE, FALSE, NULL, NULL, 130
  ),
  (
    '러닝 선글라스', '러너스 픽', 'accessory',
    '자외선 차단 · 경량 프레임',
    '장거리 도로 러닝에서 눈부심과 바람을 함께 막아 주는 경량 선글라스입니다.',
    NULL, '🕶️',
    'https://www.coupang.com/np/search?q=%EB%9F%AC%EB%8B%9D+%EC%84%A0%EA%B8%80%EB%9D%BC%EC%8A%A4', '쿠팡에서 보기',
    FALSE, FALSE, NULL, NULL, 140
  ),
  (
    '스마트워치 스포츠 스트랩', '러너스 픽', 'accessory',
    '가민·스마트워치 호환',
    '땀이 차도 미끄러지지 않는 가벼운 러닝용 스트랩입니다.',
    NULL, '⌚',
    'https://www.coupang.com/np/search?q=%EC%8A%A4%EB%A7%88%ED%8A%B8%EC%9B%8C%EC%B9%98+%EC%8A%A4%ED%8F%AC%EC%B8%A0+%EC%8A%A4%ED%8A%B8%EB%9E%A9', '쿠팡에서 보기',
    FALSE, FALSE, NULL, NULL, 150
  )
) AS v(name, brand, category, summary, description, price_text, emoji, purchase_url, purchase_label, is_partner, is_featured, coupon_rate, coupon_condition, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.crew_shop_products);

NOTIFY pgrst, 'reload schema';
