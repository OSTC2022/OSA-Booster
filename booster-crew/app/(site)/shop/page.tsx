import type { Metadata } from "next";
import Link from "next/link";

import { CopyButton } from "@/components/copy-button";
import { PartnerInquiryModal } from "@/components/partner-inquiry-modal";
import { getSession } from "@/lib/auth";
import {
  couponCodeForProduct,
  couponConditionHint,
  couponConditionLabel,
  isSafeHttpUrl,
  shopCategoryLabel,
  tierQualifiesForCondition,
  type ShopCouponRules,
} from "@/lib/shop";
import {
  getMemberShopTier,
  getShopCouponRules,
  getShopProducts,
  type ShopMemberTier,
} from "@/lib/shop-data";
import type { CrewShopProductRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "상점",
  description: "러닝 크루를 위한 제휴 러닝 용품과 크루 활동 할인 쿠폰 — 크루원 혜택을 확인해 보세요.",
  alternates: { canonical: "/shop" },
};

function ProductCard({
  p,
  tier,
  rules,
}: {
  p: CrewShopProductRow;
  tier: ShopMemberTier;
  rules: ShopCouponRules;
}) {
  const hasCoupon = Boolean(p.coupon_rate && p.coupon_condition);
  const eligible = hasCoupon && rules.enabled && tierQualifiesForCondition(tier.key, p.coupon_condition);
  const code = hasCoupon ? couponCodeForProduct(p, rules) : "";
  const urlSafe = isSafeHttpUrl(p.purchase_url);
  const imageSafe = isSafeHttpUrl(p.image_url);

  return (
    <article
      className="panel flex flex-col overflow-hidden"
      data-testid={`shop-product-${p.id}`}
      data-partner={p.is_partner ? "true" : "false"}
      data-coupon-rate={p.coupon_rate ?? ""}
    >
      <div className="relative flex h-36 items-center justify-center bg-gradient-to-br from-sky-50 via-white to-blue-50">
        {imageSafe && p.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" />
        ) : (
          <span className="text-[46px]" aria-hidden="true">
            {p.emoji || "🛍️"}
          </span>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1">
          {p.is_partner ? (
            <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm">
              크루허브 제휴
            </span>
          ) : null}
          {p.is_featured ? (
            <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold text-blue-700 shadow-sm">
              추천
            </span>
          ) : null}
        </div>
        {hasCoupon ? (
          <span className="absolute right-3 top-3 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
            {p.coupon_rate}% 쿠폰
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-slate-600">{shopCategoryLabel(p.category)}</span>
          {p.brand ? <span className="text-slate-400">{p.brand}</span> : null}
        </div>
        <h3 className="mt-1.5 text-[15px] font-extrabold leading-snug text-slate-900">{p.name}</h3>
        {p.summary ? <p className="mt-1 text-[12.5px] font-semibold text-blue-600">{p.summary}</p> : null}
        {p.description ? (
          <p className="mt-1.5 line-clamp-3 text-[12px] leading-relaxed text-slate-500">{p.description}</p>
        ) : null}
        {p.price_text ? <div className="mt-2 text-[12.5px] font-bold text-slate-700">{p.price_text}</div> : null}

        <div className="flex-1" />

        {hasCoupon && eligible ? (
          <div
            className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-2.5"
            data-testid="shop-coupon-eligible"
          >
            <div className="text-[10.5px] font-extrabold text-emerald-700">
              {p.coupon_rate}% 할인 쿠폰 · {couponConditionLabel(p.coupon_condition)}
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span
                className="font-mono text-[14px] font-extrabold tracking-wide text-emerald-900"
                data-testid="shop-coupon-code"
              >
                {code}
              </span>
              <CopyButton
                value={code}
                label="쿠폰 복사"
                className="btn-primary !px-2.5 !py-1.5 !text-[11px]"
              />
            </div>
            <p className="mt-1 text-[10.5px] leading-relaxed text-emerald-700/80">
              구매·문의 시 쿠폰 코드를 함께 알려 주세요.
            </p>
          </div>
        ) : hasCoupon ? (
          <div
            className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5"
            data-testid="shop-coupon-locked"
          >
            <div className="text-[11.5px] font-extrabold text-slate-600">
              🔒 {p.coupon_rate}% 할인 쿠폰 · {couponConditionLabel(p.coupon_condition)} 전용
            </div>
            <div className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">
              {couponConditionHint(p.coupon_condition, rules)}
            </div>
          </div>
        ) : null}

        {urlSafe && p.purchase_url ? (
          <a
            href={p.purchase_url}
            target="_blank"
            rel="sponsored nofollow noopener noreferrer"
            data-testid="shop-product-link"
            className="btn-primary mt-3 w-full !py-2.5 !text-[12.5px]"
          >
            {p.purchase_label || "구매하기"} →
          </a>
        ) : (
          <span className="btn-ghost mt-3 w-full !py-2.5 !text-[12.5px] opacity-60">준비 중</span>
        )}
      </div>
    </article>
  );
}

export default async function ShopPage() {
  // 세션·상품·쿠폰 룰을 병렬 조회한 뒤 내 등급 계산
  const [session, products, rules] = await Promise.all([
    getSession(),
    getShopProducts(false),
    getShopCouponRules(),
  ]);
  const tier = await getMemberShopTier(session, rules);

  const partnerProducts = products.filter((p) => p.is_partner);
  const generalProducts = products.filter((p) => !p.is_partner);

  const remainKm = Math.max(0, Math.round((tier.targetKm - tier.recentKm) * 10) / 10);
  const progressPct =
    tier.targetKm > 0 ? Math.min(100, Math.max(0, (tier.recentKm / tier.targetKm) * 100)) : 0;

  return (
    <div className="space-y-5" data-testid="shop-page">
      {/* Hero — 광장·공식기록 랭킹과 동일하게 우측 상단에 [🤝 입점·제휴 문의] 정렬 */}
      <section className="panel relative overflow-hidden p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-sky-100 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-blue-600">
              CREWHUB SHOP
            </span>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              상점
            </h1>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-slate-600">
              러닝에 꾸준히 필요한 것만 골라 담았습니다. 대항전에서 활약한 상위 크루와 활동 우수 크루원에게는 전용
              할인 쿠폰이 함께 열립니다.
            </p>
          </div>
          <div className="shrink-0">
            <PartnerInquiryModal />
          </div>
        </div>
      </section>

      {/* 내 쿠폰 혜택 */}
      <section className="panel p-5" data-testid="shop-coupon-panel" data-tier={tier.key}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold text-slate-900">🎟️ 내 크루원 할인 쿠폰</h2>
          {tier.crewName ? (
            <span className="text-[11.5px] font-bold text-slate-500">
              {tier.memberName} · {tier.crewName}
            </span>
          ) : null}
        </div>

        {tier.key === "guest" ? (
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[12.5px] leading-relaxed text-slate-600">
              로그인하면 대항전 상위 크루·활동 우수 크루원 할인 쿠폰({rules.activeRate}%·{rules.topCrewRate}%)이
              표시됩니다.
            </p>
            <Link href="/login?next=/shop" className="btn-primary shrink-0 !px-4 !py-2 !text-[12px]">
              로그인
            </Link>
          </div>
        ) : tier.key === "crewless" ? (
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[12.5px] leading-relaxed text-slate-600">
              크루에 가입·승인된 회원에게 할인 쿠폰이 열립니다. 크루원이 되면 활동 거리와 대항전 순위에 따라{" "}
              {rules.activeRate}%·{rules.topCrewRate}% 쿠폰을 받을 수 있어요.
            </p>
            <Link href="/lounge?tab=crews" className="btn-ghost shrink-0 !px-4 !py-2 !text-[12px]">
              크루 둘러보기
            </Link>
          </div>
        ) : tier.key === "top_crew" ? (
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-700">
                🏆 대항전 상위 크루 혜택
              </span>
              <p className="mt-1.5 text-[12.5px] font-semibold text-slate-700">
                {tier.crewName}
                {tier.seasonName ? ` · ${tier.seasonName}` : ""}
                {tier.crewRank ? ` ${tier.crewRank}위 / ${tier.crewCount}크루` : " 상위 크루"}
              </p>
              <p className="mt-0.5 text-[11.5px] text-slate-500">
                크루원 전원이 {tier.rate}% 할인 쿠폰을 사용할 수 있습니다.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2">
              <div>
                <div className="text-[10px] font-extrabold text-emerald-700">{tier.rate}% 쿠폰 코드</div>
                <div className="font-mono text-[15px] font-extrabold tracking-wide text-emerald-900" data-testid="shop-tier-code">
                  {tier.code}
                </div>
              </div>
              {tier.code ? (
                <CopyButton value={tier.code} label="복사" className="btn-primary !px-2.5 !py-1.5 !text-[11px]" />
              ) : null}
            </div>
          </div>
        ) : tier.key === "active_member" ? (
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700">
                🔥 활동 우수 크루원 혜택
              </span>
              <p className="mt-1.5 text-[12.5px] font-semibold text-slate-700">
                최근 {tier.activeDays}일 {tier.recentKm}km 달성 (기준 {tier.targetKm}km)
              </p>
              <p className="mt-0.5 text-[11.5px] text-slate-500">
                대항전 상위 {tier.topCrewCount}위 크루가 되면 {tier.topCrewRate}% 쿠폰도 열립니다.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2">
              <div>
                <div className="text-[10px] font-extrabold text-emerald-700">{tier.rate}% 쿠폰 코드</div>
                <div className="font-mono text-[15px] font-extrabold tracking-wide text-emerald-900" data-testid="shop-tier-code">
                  {tier.code}
                </div>
              </div>
              {tier.code ? (
                <CopyButton value={tier.code} label="복사" className="btn-primary !px-2.5 !py-1.5 !text-[11px]" />
              ) : null}
            </div>
          </div>
        ) : (
          <div className="mt-3">
            <p className="text-[12.5px] leading-relaxed text-slate-700">
              최근 {tier.activeDays}일 <b className="text-blue-600">{tier.recentKm}km</b> / {tier.targetKm}km
              {tier.targetKm > 0 && remainKm > 0 ? (
                <>
                  {" "}
                  — <b className="text-slate-900">{remainKm}km</b> 더 달리면 {rules.activeRate}% 쿠폰 코드가 열립니다.
                </>
              ) : (
                "."
              )}
            </p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sky-50" data-testid="shop-tier-progress">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-slate-500">
              또는 최근 시즌 대항전 상위 {tier.topCrewCount}위 크루({tier.topCrewRate}% 쿠폰)에 들면 바로 받을 수
              있어요.
              {tier.crewRank ? ` 지금 ${tier.crewName ?? "내 크루"}는 ${tier.crewRank}위 / ${tier.crewCount}크루입니다.` : ""}
            </p>
          </div>
        )}
      </section>

      {/* 제휴·할인 특전 상품 */}
      {partnerProducts.length > 0 && (
        <section data-testid="shop-partner-section">
          <div className="mb-3 flex items-end justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-extrabold text-slate-900">크루허브 제휴 · 할인 특전 상품</h2>
              <p className="mt-0.5 text-[12px] text-slate-500">
                상위 크루·활동 우수 크루원 쿠폰 코드를 적용할 수 있는 제휴 상품입니다.
              </p>
            </div>
            <span className="shrink-0 text-[11px] font-bold text-emerald-600">
              {partnerProducts.length}개
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {partnerProducts.map((p) => (
              <ProductCard key={p.id} p={p} tier={tier} rules={rules} />
            ))}
          </div>
        </section>
      )}

      {/* 추천 상품 */}
      {generalProducts.length > 0 && (
        <section data-testid="shop-general-section">
          <div className="mb-3 flex items-end justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-extrabold text-slate-900">추천 상품</h2>
              <p className="mt-0.5 text-[12px] text-slate-500">
                매일 꾸준히 달리는 데 실제로 필요한 기본 장비만 모았습니다.
              </p>
            </div>
            <span className="shrink-0 text-[11px] font-bold text-slate-400">{generalProducts.length}개</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {generalProducts.map((p) => (
              <ProductCard key={p.id} p={p} tier={tier} rules={rules} />
            ))}
          </div>
        </section>
      )}

      {products.length === 0 && (
        <section className="panel p-10 text-center text-[13px] text-slate-500">
          아직 등록된 상품이 없습니다. 운영자가 상품을 추가하면 여기에 표시됩니다.
        </section>
      )}

      {/* 최소 법적 고지 */}
      <p className="pt-2 text-center text-[10.5px] leading-relaxed text-slate-400" data-testid="shop-disclosure">
        일부 상품 링크는 제휴 마케팅 활동의 일환으로, 구매 시 운영자가 일정 수수료를 받을 수 있습니다.
        <br />
        상품·배송·교환·환불 문의는 각 판매처의 안내를 따릅니다.
      </p>
    </div>
  );
}
