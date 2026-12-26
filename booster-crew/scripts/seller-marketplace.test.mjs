/**
 * 크루원 전문 러닝 스토어 · 판매자 센터 · 주문/결제 어댑터 단위 테스트
 *   실행: node --test scripts/seller-marketplace.test.mjs   (booster-crew 폴더에서)
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  CARRIERS,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  ORDER_STATUS_LABEL,
  FULFILLMENT_STATUS_LABEL,
  PRODUCT_STATUS_LABEL,
  STORE_CATEGORIES,
  cartCount,
  cartLineKey,
  computeCartSummary,
  deriveOrderStatus,
  discountPercent,
  effectiveOptionStock,
  formatPhoneKr,
  formatWon,
  formatWonNumber,
  freeShippingProgressPct,
  generateOrderNo,
  isStoreProductSoldOut,
  isValidOrderNo,
  isValidPhoneDigits,
  isValidTrackingNo,
  kstDateCompact,
  normalizePhoneDigits,
  normalizeStoreCategory,
  nutritionHasContent,
  optionUnitPrice,
  parseDetailMd,
  parseIngredientsText,
  parsePriceInput,
  parseProductNutrition,
  parseProductOptions,
  parseStoreImages,
  paymentStatusLabel,
  remainingForFreeShipping,
  shippingFeeForGroup,
  storeCategoryEmoji,
  storeCategoryLabel,
  validateCheckoutInput,
  validateStoreProductInput,
} from "../lib/shop-store.ts";

test("카테고리 — 새 5분류 + 옛 공식 상품 카테고리 매핑", () => {
  assert.deepEqual(
    STORE_CATEGORIES.map((c) => c.id),
    ["amino", "energy", "gear", "accessories", "apparel"],
  );
  assert.equal(normalizeStoreCategory("amino"), "amino");
  assert.equal(normalizeStoreCategory("nutrition"), "energy"); // 옛 공식 분류 → 에너지젤·수분
  assert.equal(normalizeStoreCategory("recovery"), "amino");
  assert.equal(normalizeStoreCategory("shoes"), "gear");
  assert.equal(normalizeStoreCategory("socks"), "accessories");
  assert.equal(normalizeStoreCategory("accessory"), "accessories");
  assert.equal(normalizeStoreCategory("apparel"), "apparel");
  assert.equal(normalizeStoreCategory("뭔가이상한값"), "gear");
  assert.equal(storeCategoryLabel("amino"), "아미노산·회복");
  assert.equal(storeCategoryLabel("nutrition"), "에너지젤·수분");
  assert.equal(storeCategoryEmoji("energy"), "⚡");
});

test("옵션 JSON — 정상/중복/잘못된 값/문자열 JSON", () => {
  const opts = parseProductOptions([
    { label: "레몬맛 30포", priceDelta: 0, stock: 20 },
    { label: "포도맛 60포", priceDelta: "5000", stock: "" },
    { label: "레몬맛 30포", priceDelta: 9 }, // 중복 → 버림
    { label: "", priceDelta: 0 }, // 빈 이름 → 버림
    null,
  ]);
  assert.equal(opts.length, 2);
  assert.deepEqual(opts[0], { label: "레몬맛 30포", priceDelta: 0, stock: 20 });
  assert.deepEqual(opts[1], { label: "포도맛 60포", priceDelta: 5000, stock: null });
  assert.deepEqual(parseProductOptions("[]"), []);
  assert.deepEqual(parseProductOptions("not json"), []);
  assert.deepEqual(parseProductOptions(null), []);
});

test("영양·섭취 가이드 JSON — 비어 있으면 null", () => {
  assert.equal(parseProductNutrition({ servingSize: " ", timing: "", ingredients: [], notes: "" }), null);
  assert.equal(parseProductNutrition(null), null);
  const n = parseProductNutrition({
    servingSize: "1포(10g)",
    timing: "러닝 전후 30분",
    ingredients: [
      { name: "BCAA", amount: "3,000mg" },
      { name: "L-글루타민", amount: "1,000mg" },
      { name: "", amount: "x" }, // 이름 없는 성분 버림
    ],
    notes: "하루 2회",
  });
  assert.equal(n.servingSize, "1포(10g)");
  assert.equal(n.timing, "러닝 전후 30분");
  assert.equal(n.ingredients.length, 2);
  assert.equal(n.ingredients[0].amount, "3,000mg");
  assert.equal(nutritionHasContent(n), true);
  assert.equal(nutritionHasContent(null), false);
});

test("이미지 URL 목록 — http(s)만, 중복 제거, 최대 장수", () => {
  const imgs = parseStoreImages(
    ["https://a.example/1.jpg", "javascript:alert(1)", "https://a.example/1.jpg", "http://b.example/2.png"],
    6,
  );
  assert.deepEqual(imgs, ["https://a.example/1.jpg", "http://b.example/2.png"]);
  const many = parseStoreImages(Array.from({ length: 10 }, (_, i) => `https://x.example/${i}.jpg`), 6);
  assert.equal(many.length, 6);
  assert.deepEqual(parseStoreImages('["https://x.example/a.jpg"]'), ["https://x.example/a.jpg"]);
});

test("가격·할인·배송비 계산", () => {
  assert.equal(optionUnitPrice(25000, { label: "60포", priceDelta: 5000, stock: null }), 30000);
  assert.equal(optionUnitPrice(25000, null), 25000);
  assert.equal(optionUnitPrice(1000, { label: "x", priceDelta: -5000, stock: null }), 0); // 0원 미만 방지
  assert.equal(discountPercent(25000, 32000), 22);
  assert.equal(discountPercent(30000, 25000), 0); // 정상가가 더 작으면 할인 없음
  assert.equal(discountPercent(30000, null), 0);
  assert.equal(formatWon(25000), "25,000원");
  assert.equal(formatWon(null), "-");
  assert.equal(formatWonNumber(1234567), "1,234,567");
  assert.equal(parsePriceInput("25,000원"), 25000);
  assert.equal(parsePriceInput(12000), 12000);
  assert.equal(parsePriceInput(""), null);

  // 배송비: 50,000원 이상 무료(기본 3,000원)
  assert.equal(shippingFeeForGroup(49999, 3000, 50000), 3000);
  assert.equal(shippingFeeForGroup(50000, 3000, 50000), 0);
  assert.equal(shippingFeeForGroup(1000, 0, 50000), 0); // 배송비 0 → 항상 무료
  assert.equal(shippingFeeForGroup(1000, 3000, 0), 3000); // 기준 없음
  assert.equal(remainingForFreeShipping(38000, 3000, 50000), 12000);
  assert.equal(remainingForFreeShipping(50000, 3000, 50000), 0);
  assert.equal(remainingForFreeShipping(1000, 0, 50000), 0);
  assert.equal(freeShippingProgressPct(25000, 50000), 50);
  assert.equal(freeShippingProgressPct(99999, 50000), 100);
});

test("재고 — 옵션 재고 우선, 품절 판정", () => {
  assert.equal(effectiveOptionStock(10, { label: "a", priceDelta: 0, stock: 3 }), 3);
  assert.equal(effectiveOptionStock(10, { label: "a", priceDelta: 0, stock: null }), 10);
  assert.equal(effectiveOptionStock(null, null), null); // 무제한
  assert.equal(isStoreProductSoldOut({ status: "soldout", stockQty: 5 }), true);
  assert.equal(isStoreProductSoldOut({ status: "active", stockQty: 0, options: [] }), true);
  assert.equal(isStoreProductSoldOut({ status: "active", stockQty: null, options: [] }), false);
  // 옵션이 모두 재고 0 이면 품절
  assert.equal(
    isStoreProductSoldOut({
      status: "active",
      stockQty: 10,
      options: [
        { label: "a", priceDelta: 0, stock: 0 },
        { label: "b", priceDelta: 0, stock: 0 },
      ],
    }),
    true,
  );
  // 하나라도 재고가 있으면 판매 가능
  assert.equal(
    isStoreProductSoldOut({
      status: "active",
      stockQty: 10,
      options: [
        { label: "a", priceDelta: 0, stock: 0 },
        { label: "b", priceDelta: 0, stock: 2 },
      ],
    }),
    false,
  );
});

test("주문번호 CO-YYYYMMDD-XXXX — KST 날짜 기준 · 형식 검증", () => {
  // 2026-12-26 00:10 KST = 2026-12-25 15:10 UTC
  const kstEarly = new Date("2026-12-25T15:10:00Z");
  assert.equal(kstDateCompact(kstEarly), "20261226");
  const no = generateOrderNo(kstEarly, () => 0);
  assert.equal(no, "CO-20261226-2222");
  assert.match(no, /^CO-\d{8}-[0-9A-Z]{4}$/);
  const tail = no.slice(-4);
  assert.ok(!tail.includes("0") && !tail.includes("1") && !tail.includes("O") && !tail.includes("I"));
  const varied = generateOrderNo(new Date("2026-12-26T03:00:00Z"), () => 0.999999);
  assert.equal(varied, "CO-20261226-ZZZZ");
  assert.equal(isValidOrderNo(no), true);
  assert.equal(isValidOrderNo("co-20261226-abcd"), true);
  assert.equal(isValidOrderNo("CO-20261226-ABC"), false);
  assert.equal(isValidOrderNo("XX-20261226-ABCD"), false);
});

test("연락처 — 숫자 정규화 · 하이픈 포맷 · 검증", () => {
  assert.equal(normalizePhoneDigits("010-1234-5678"), "01012345678");
  assert.equal(formatPhoneKr("01012345678"), "010-1234-5678");
  assert.equal(formatPhoneKr("0212345678"), "02-1234-5678");
  assert.equal(isValidPhoneDigits("01012345678"), true);
  assert.equal(isValidPhoneDigits("010123"), false);
  assert.equal(isValidPhoneDigits("1234567890"), false);
});

test("상태 라벨 · 전이 도출", () => {
  assert.equal(paymentStatusLabel("pending", "bank_transfer"), "입금 대기");
  assert.equal(paymentStatusLabel("pending", "toss_card"), "결제 대기");
  assert.equal(paymentStatusLabel("paid", "bank_transfer"), "결제 완료");
  assert.equal(PAYMENT_METHOD_LABEL.bank_transfer, "무통장입금");
  assert.equal(PAYMENT_STATUS_LABEL.refunded, "환불 완료");
  assert.equal(ORDER_STATUS_LABEL.shipped, "배송 중");
  assert.equal(FULFILLMENT_STATUS_LABEL.preparing, "준비 중");
  assert.equal(PRODUCT_STATUS_LABEL.soldout, "품절");
  assert.ok(CARRIERS.includes("CJ대한통운"));

  // 주문 상태 자동 계산
  assert.equal(deriveOrderStatus(["placed", "placed"], "pending"), "placed");
  assert.equal(deriveOrderStatus(["placed"], "paid"), "paid");
  assert.equal(deriveOrderStatus(["preparing", "placed"], "paid"), "preparing");
  assert.equal(deriveOrderStatus(["shipped", "delivered"], "paid"), "shipped");
  assert.equal(deriveOrderStatus(["delivered", "delivered"], "paid"), "delivered");
  assert.equal(deriveOrderStatus(["canceled", "canceled"], "paid"), "canceled");
  assert.equal(deriveOrderStatus(["delivered", "canceled"], "paid"), "delivered");

  assert.equal(isValidTrackingNo("1234-5678-9012"), true);
  assert.equal(isValidTrackingNo("12345"), false);
  assert.equal(isValidTrackingNo("abc123456"), true);
});

test("상품 입력 검증 — 판매자 센터 폼", () => {
  const base = {
    name: "BCAA 3000 아미노산 자몽맛 30포",
    brand: "CrewOne Lab",
    category: "amino",
    summary: "러닝 후 30분, 빠른 회복",
    priceKrw: 25000,
    originalPriceKrw: 32000,
    stockQty: 50,
    options: [
      { label: "레몬맛 30포", priceDelta: 0, stock: 20 },
      { label: "포도맛 60포", priceDelta: 12000, stock: 10 },
    ],
    nutrition: {
      servingSize: "1포(10g)",
      timing: "러닝 전후 30분",
      ingredients: [{ name: "BCAA", amount: "3,000mg" }],
      notes: "하루 2회",
    },
    shippingFeeKrw: 3000,
    freeShippingOverKrw: 50000,
    detailMd: "## BCAA 3000\n- 2:1:1 배합",
    images: ["https://cdn.example/a.jpg"],
    emoji: "🧬",
  };
  const ok = validateStoreProductInput(base);
  assert.equal(ok.ok, true);
  assert.equal(ok.value.category, "amino");
  assert.equal(ok.value.options.length, 2);
  assert.equal(ok.value.nutrition.timing, "러닝 전후 30분");

  // 기본값 — 재고 비우면 무제한(null), 배송비 기본 3000/50000
  const minimal = validateStoreProductInput({ name: "에너지젤 6포", category: "energy", priceKrw: "18000" });
  assert.equal(minimal.ok, true);
  assert.equal(minimal.value.stockQty, null);
  assert.equal(minimal.value.shippingFeeKrw, 3000);
  assert.equal(minimal.value.freeShippingOverKrw, 50000);
  assert.equal(minimal.value.nutrition, null);

  assert.equal(validateStoreProductInput({ ...base, name: "a" }).ok, false);
  assert.equal(validateStoreProductInput({ ...base, category: "mystery" }).ok, false);
  assert.equal(validateStoreProductInput({ ...base, priceKrw: 50 }).ok, false);
  assert.equal(validateStoreProductInput({ ...base, originalPriceKrw: 10000 }).ok, false); // 정상가 < 판매가
  assert.equal(validateStoreProductInput({ ...base, stockQty: -1 }).ok, false);
  assert.equal(validateStoreProductInput({ ...base, shippingFeeKrw: -100 }).ok, false);
  assert.equal(
    validateStoreProductInput({ ...base, options: [{ label: "a", priceDelta: 0 }, { label: "a", priceDelta: 0 }] }).ok,
    false,
  );
  assert.equal(validateStoreProductInput({ ...base, options: [{ label: "a", priceDelta: -30000 }] }).ok, false);
  assert.equal(
    validateStoreProductInput({ ...base, images: Array.from({ length: 7 }, (_, i) => `https://x.example/${i}.jpg`) }).ok,
    false,
  );
  // 이미지 중 http(s) 아닌 값은 걸러짐
  const filtered = validateStoreProductInput({ ...base, images: ["javascript:1", "https://ok.example/a.jpg"] });
  assert.equal(filtered.ok, true);
  assert.deepEqual(filtered.value.images, ["https://ok.example/a.jpg"]);
});

test("상세 설명 마크다운 파서", () => {
  const blocks = parseDetailMd("## 제목\n- 항목 하나\n- 항목 둘\n\n> 인용\n---\n본문 문단");
  assert.deepEqual(
    blocks.map((b) => b.type),
    ["h", "li", "li", "quote", "hr", "p"],
  );
  assert.equal(blocks[0].text, "제목");
  assert.equal(blocks[5].text, "본문 문단");
  assert.deepEqual(parseDetailMd(""), []);
  assert.deepEqual(parseDetailMd(null), []);
});

test("성분 텍스트 파싱 — 쉼표/공백 구분", () => {
  const rows = parseIngredientsText("BCAA 3,000mg\nL-글루타민, 1,000mg; 나트륨 300mg");
  assert.equal(rows.length, 3);
  assert.equal(rows[0].name, "BCAA");
  assert.equal(rows[0].amount, "3,000mg");
  assert.equal(rows[1].name, "L-글루타민");
  assert.equal(rows[1].amount, "1,000mg");
  assert.equal(rows[2].name, "나트륨");
  assert.equal(rows[2].amount, "300mg");
});

test("장바구니 합계 — 판매자별 배송비·무료배송 게이지", () => {
  const line = (over) => ({
    productId: "p1",
    optionLabel: "레몬맛 30포",
    qty: 1,
    name: "BCAA 3000",
    brand: "CrewOne Lab",
    image: null,
    emoji: "🧬",
    category: "amino",
    sellerId: "s1",
    sellerName: "러너랩",
    unitPrice: 25000,
    stockQty: 10,
    shippingFeeKrw: 3000,
    freeShippingOverKrw: 50000,
    ...over,
  });
  assert.equal(cartLineKey("p1", "레몬맛 30포"), "p1::레몬맛 30포");
  assert.equal(cartCount([{ qty: 2 }, { qty: 3 }]), 5);

  const one = computeCartSummary([line({ qty: 1 })]);
  assert.equal(one.subtotal, 25000);
  assert.equal(one.shippingFee, 3000);
  assert.equal(one.total, 28000);
  assert.equal(one.groups.length, 1);
  assert.equal(one.groups[0].remainingForFree, 25000);
  assert.equal(one.groups[0].progressPct, 50);
  assert.equal(one.groups[0].freeApplied, false);

  const free = computeCartSummary([line({ qty: 2 })]);
  assert.equal(free.subtotal, 50000);
  assert.equal(free.shippingFee, 0);
  assert.equal(free.total, 50000);
  assert.equal(free.groups[0].freeApplied, true);

  // 서로 다른 판매자 2곳 — 배송비 각각 계산
  const two = computeCartSummary([
    line({ qty: 1 }),
    line({ productId: "p2", sellerId: "s2", sellerName: "젤하우스", unitPrice: 12000, qty: 1, freeShippingOverKrw: 30000 }),
  ]);
  assert.equal(two.groups.length, 2);
  assert.equal(two.subtotal, 37000);
  assert.equal(two.shippingFee, 6000);
  assert.equal(two.total, 43000);
  assert.equal(two.groups.find((g) => g.sellerId === "s2").remainingForFree, 18000);
});

test("주문서 입력 검증 — 비회원도 주문 가능", () => {
  const base = {
    buyerName: "김러너",
    buyerPhone: "010-1234-5678",
    buyerEmail: "runner@example.com",
    receiverName: "김러너",
    receiverPhone: "010-1234-5678",
    zipCode: "18101",
    address1: "경기도 오산시 오산로 393",
    address2: "3층",
    deliveryMemo: "문 앞에 놓아 주세요",
  };
  const ok = validateCheckoutInput(base);
  assert.equal(ok.ok, true);
  assert.equal(ok.value.buyerPhone, "01012345678"); // 숫자로 정규화 저장
  assert.equal(ok.value.receiverPhone, "01012345678");

  // 이메일 선택
  assert.equal(validateCheckoutInput({ ...base, buyerEmail: "" }).ok, true);
  assert.equal(validateCheckoutInput({ ...base, buyerEmail: "not-an-email" }).ok, false);
  assert.equal(validateCheckoutInput({ ...base, buyerName: " " }).ok, false);
  assert.equal(validateCheckoutInput({ ...base, buyerPhone: "010-12" }).ok, false);
  assert.equal(validateCheckoutInput({ ...base, receiverName: "" }).ok, false);
  assert.equal(validateCheckoutInput({ ...base, receiverPhone: "02" }).ok, false);
  assert.equal(validateCheckoutInput({ ...base, address1: "" }).ok, false);
});
