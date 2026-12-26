-- =============================================================================
-- 060_seller_marketplace.sql
-- 크루원 전문 러닝 스토어 · 판매자 센터 · 주문/배송/결제 어댑터
--
--   1) crew_sellers — 총관리자가 지정한 판매자(셀러) 프로필
--      · member_id UNIQUE → crew_members(id) ON DELETE CASCADE
--      · store_name(상점명), slug, bio(소개), cs_contact(CS 연락처),
--        business_no(사업자번호, 선택), bank_name/bank_account/bank_holder(무통장 입금 계좌, 선택)
--      · status — 'active' 판매 중 | 'suspended' 판매 정지(상품 비노출)
--   2) crew_shop_products 확장 (기존 공식 상품 컬럼·데이터는 그대로 보존, 컬럼만 추가)
--      · seller_id UUID NULL REFERENCES crew_sellers(id) ON DELETE SET NULL — NULL 이면 크루원 공식 스토어
--      · category — 'amino'(아미노산·회복) | 'energy'(에너지젤·수분) | 'gear'(러닝기어) | 'accessories'(액세서리) | 'apparel'(어패럴)
--                   (기존 공식 상품의 옛 값 shoes/socks/accessory/nutrition/recovery 는 UI 에서 새 분류로 매핑)
--      · brand, price_krw, original_price_krw, stock_qty(NULL=무제한)
--      · options_json — [{label, priceDelta, stock}] (맛/용량/사이즈 등)
--      · nutrition_json — {servingSize, timing, ingredients:[{name, amount}], notes} (아미노산·보충제·젤 특화)
--      · shipping_fee_krw(기본 3000), free_shipping_over_krw(기본 50000)
--      · detail_md(상세 설명), images_json(이미지 URL 배열), status('active'|'soldout'|'hidden'), is_featured(이미 있음)
--   3) crew_shop_orders · crew_shop_order_items — 주문·결제·배송·운송장
--      · order_no 'CO-YYYYMMDD-XXXX' (고유) · buyer_member_id NULL 허용(비회원 주문)
--      · payment_method 'toss_card' | 'bank_transfer'
--      · payment_status 'pending'|'paid'|'failed'|'canceled'|'refunded'
--      · order_status 'placed'|'paid'|'preparing'|'shipped'|'delivered'|'canceled'
--      · order_items.fulfillment_status 'placed'|'preparing'|'shipped'|'delivered'|'canceled' + carrier/tracking_no/shipped_at
--   4) crew_site_settings — 'shop_official_bank' 공식 무통장 입금 계좌(판매자 계좌가 없을 때 안내)
--   5) RLS: 전면 차단(정책 없음) + anon/authenticated REVOKE → 앱 서버(service role)만 접근
--   6) 재실행 안전(idempotent) · 기존 상품 데이터는 status 기본값만 정리(비노출 상품 → hidden)
-- =============================================================================

-- 1) 판매자(셀러)
CREATE TABLE IF NOT EXISTS public.crew_sellers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL UNIQUE REFERENCES public.crew_members(id) ON DELETE CASCADE,
  store_name TEXT NOT NULL,
  slug TEXT UNIQUE,
  bio TEXT,
  cs_contact TEXT,
  business_no TEXT,
  bank_name TEXT,
  bank_account TEXT,
  bank_holder TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_sellers_store_name_check CHECK (char_length(btrim(store_name)) >= 1),
  CONSTRAINT crew_sellers_status_check CHECK (status IN ('active', 'suspended'))
);
CREATE INDEX IF NOT EXISTS crew_sellers_status_idx
  ON public.crew_sellers (status, created_at DESC);

-- 2) 상품 테이블 확장 (기존 컬럼·데이터 보존)
ALTER TABLE public.crew_shop_products ADD COLUMN IF NOT EXISTS seller_id UUID REFERENCES public.crew_sellers(id) ON DELETE SET NULL;
ALTER TABLE public.crew_shop_products ADD COLUMN IF NOT EXISTS price_krw INTEGER;
ALTER TABLE public.crew_shop_products ADD COLUMN IF NOT EXISTS original_price_krw INTEGER;
ALTER TABLE public.crew_shop_products ADD COLUMN IF NOT EXISTS stock_qty INTEGER;
ALTER TABLE public.crew_shop_products ADD COLUMN IF NOT EXISTS options_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.crew_shop_products ADD COLUMN IF NOT EXISTS nutrition_json JSONB;
ALTER TABLE public.crew_shop_products ADD COLUMN IF NOT EXISTS shipping_fee_krw INTEGER NOT NULL DEFAULT 3000;
ALTER TABLE public.crew_shop_products ADD COLUMN IF NOT EXISTS free_shipping_over_krw INTEGER NOT NULL DEFAULT 50000;
ALTER TABLE public.crew_shop_products ADD COLUMN IF NOT EXISTS detail_md TEXT;
ALTER TABLE public.crew_shop_products ADD COLUMN IF NOT EXISTS images_json JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.crew_shop_products ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

-- 기존 비노출(is_hidden=true) 공식 상품은 새 상태값에서도 hidden 으로 (재실행 안전 — status 가 active 인 행만 정리)
UPDATE public.crew_shop_products SET status = 'hidden' WHERE is_hidden = TRUE AND status = 'active';

-- 제약 (이름 있는 제약은 IF NOT EXISTS 가 없어 DO 블록으로 안전하게 추가)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'crew_shop_products_status_check') THEN
    ALTER TABLE public.crew_shop_products
      ADD CONSTRAINT crew_shop_products_status_check CHECK (status IN ('active', 'soldout', 'hidden'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'crew_shop_products_price_krw_check') THEN
    ALTER TABLE public.crew_shop_products
      ADD CONSTRAINT crew_shop_products_price_krw_check CHECK (price_krw IS NULL OR price_krw >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'crew_shop_products_original_price_krw_check') THEN
    ALTER TABLE public.crew_shop_products
      ADD CONSTRAINT crew_shop_products_original_price_krw_check CHECK (original_price_krw IS NULL OR original_price_krw >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'crew_shop_products_stock_qty_check') THEN
    ALTER TABLE public.crew_shop_products
      ADD CONSTRAINT crew_shop_products_stock_qty_check CHECK (stock_qty IS NULL OR stock_qty >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'crew_shop_products_shipping_fee_krw_check') THEN
    ALTER TABLE public.crew_shop_products
      ADD CONSTRAINT crew_shop_products_shipping_fee_krw_check CHECK (shipping_fee_krw >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'crew_shop_products_free_shipping_over_krw_check') THEN
    ALTER TABLE public.crew_shop_products
      ADD CONSTRAINT crew_shop_products_free_shipping_over_krw_check CHECK (free_shipping_over_krw >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS crew_shop_products_seller_idx
  ON public.crew_shop_products (seller_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_shop_products_status_idx
  ON public.crew_shop_products (status, is_featured DESC, created_at DESC);

-- 3) 주문 · 주문 상품
CREATE TABLE IF NOT EXISTS public.crew_shop_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no TEXT NOT NULL UNIQUE,
  buyer_member_id UUID REFERENCES public.crew_members(id) ON DELETE SET NULL,
  buyer_name TEXT NOT NULL,
  buyer_phone TEXT NOT NULL,
  buyer_email TEXT,
  receiver_name TEXT NOT NULL,
  receiver_phone TEXT NOT NULL,
  zip_code TEXT,
  address1 TEXT NOT NULL,
  address2 TEXT,
  delivery_memo TEXT,
  subtotal_krw INTEGER NOT NULL DEFAULT 0,
  shipping_fee_krw INTEGER NOT NULL DEFAULT 0,
  total_krw INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  payment_key TEXT,
  payment_meta_json JSONB,
  order_status TEXT NOT NULL DEFAULT 'placed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_shop_orders_payment_method_check CHECK (payment_method IN ('toss_card', 'bank_transfer')),
  CONSTRAINT crew_shop_orders_payment_status_check CHECK (payment_status IN ('pending', 'paid', 'failed', 'canceled', 'refunded')),
  CONSTRAINT crew_shop_orders_order_status_check CHECK (order_status IN ('placed', 'paid', 'preparing', 'shipped', 'delivered', 'canceled')),
  CONSTRAINT crew_shop_orders_total_check CHECK (total_krw >= 0)
);
CREATE INDEX IF NOT EXISTS crew_shop_orders_buyer_idx
  ON public.crew_shop_orders (buyer_member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_shop_orders_phone_idx
  ON public.crew_shop_orders (buyer_phone, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_shop_orders_status_idx
  ON public.crew_shop_orders (order_status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.crew_shop_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.crew_shop_orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.crew_shop_products(id) ON DELETE SET NULL,
  seller_id UUID REFERENCES public.crew_sellers(id) ON DELETE SET NULL,
  title_snapshot TEXT NOT NULL,
  option_label TEXT,
  unit_price_krw INTEGER NOT NULL DEFAULT 0,
  qty INTEGER NOT NULL DEFAULT 1,
  line_total_krw INTEGER NOT NULL DEFAULT 0,
  carrier TEXT,
  tracking_no TEXT,
  fulfillment_status TEXT NOT NULL DEFAULT 'placed',
  shipped_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crew_shop_order_items_qty_check CHECK (qty > 0),
  CONSTRAINT crew_shop_order_items_fulfillment_status_check
    CHECK (fulfillment_status IN ('placed', 'preparing', 'shipped', 'delivered', 'canceled'))
);
CREATE INDEX IF NOT EXISTS crew_shop_order_items_order_idx
  ON public.crew_shop_order_items (order_id);
CREATE INDEX IF NOT EXISTS crew_shop_order_items_seller_idx
  ON public.crew_shop_order_items (seller_id, fulfillment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_shop_order_items_product_idx
  ON public.crew_shop_order_items (product_id);

-- 4) 공식 무통장 입금 계좌 기본값 (판매자 계좌가 없는 주문에 안내)
INSERT INTO public.crew_site_settings (key, value)
VALUES ('shop_official_bank', '{"bankName":"","bankAccount":"","bankHolder":""}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 5) RLS 전면 차단 · anon/authenticated REVOKE (service_role API 경유만 허용)
ALTER TABLE public.crew_sellers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_shop_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crew_shop_order_items ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.crew_sellers FROM anon, authenticated;
REVOKE ALL ON public.crew_shop_orders FROM anon, authenticated;
REVOKE ALL ON public.crew_shop_order_items FROM anon, authenticated;

COMMENT ON TABLE public.crew_sellers IS
  '크루원 전문 러닝 스토어 판매자(셀러) — 총관리자가 지정. status=suspended 면 상품 비노출';
COMMENT ON COLUMN public.crew_shop_products.seller_id IS
  '판매자(crew_sellers.id). NULL 이면 크루원 공식 스토어 상품';
COMMENT ON COLUMN public.crew_shop_products.status IS
  'active 판매 중 / soldout 품절 / hidden 숨김';
COMMENT ON COLUMN public.crew_shop_products.stock_qty IS
  '재고 수량 — NULL 이면 무제한';
COMMENT ON COLUMN public.crew_shop_products.options_json IS
  '옵션 배열 [{label, priceDelta, stock}] — 맛/용량/사이즈 등. stock NULL 이면 상품 재고를 따름';
COMMENT ON COLUMN public.crew_shop_products.nutrition_json IS
  '영양·섭취 가이드 {servingSize, timing, ingredients:[{name, amount}], notes} — 아미노산·보충제·에너지젤 특화';
COMMENT ON TABLE public.crew_shop_orders IS
  '크루원 스토어 주문 — order_no CO-YYYYMMDD-XXXX. 비회원 주문 가능(buyer_member_id NULL)';
COMMENT ON TABLE public.crew_shop_order_items IS
  '주문 상품 — 판매자별 배송·운송장(fulfillment_status, carrier, tracking_no)';

NOTIFY pgrst, 'reload schema';
