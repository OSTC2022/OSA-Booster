"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  CARRIERS,
  FULFILLMENT_STATUS_LABEL,
  PRODUCT_STATUS_LABEL,
  STORE_CATEGORIES,
  formatWon,
  parseIngredientsText,
  parsePriceInput,
  storeCategoryEmoji,
  type StoreOrderView,
} from "@/lib/shop-store";
import type { SellerOrderView, SellerOverview, SellerProfile, SellerStats } from "@/lib/seller-server";
import type { StoreProductView } from "@/lib/shop-store-server";

type Toast = { tone: "ok" | "err"; text: string } | null;

type OptionDraft = { label: string; priceDelta: string; stock: string };

type ProductFormState = {
  id: string | null;
  name: string;
  brand: string;
  category: string;
  summary: string;
  priceKrw: string;
  originalPriceKrw: string;
  stockQty: string;
  shippingFeeKrw: string;
  freeShippingOverKrw: string;
  options: OptionDraft[];
  servingSize: string;
  timing: string;
  ingredientsText: string;
  notes: string;
  detailMd: string;
  images: string[];
  emoji: string;
};

const EMPTY_FORM: ProductFormState = {
  id: null,
  name: "",
  brand: "",
  category: "amino",
  summary: "",
  priceKrw: "",
  originalPriceKrw: "",
  stockQty: "",
  shippingFeeKrw: "3000",
  freeShippingOverKrw: "50000",
  options: [],
  servingSize: "",
  timing: "",
  ingredientsText: "",
  notes: "",
  detailMd: "",
  images: [],
  emoji: "",
};

function formFromProduct(p: StoreProductView): ProductFormState {
  return {
    id: p.id,
    name: p.name,
    brand: p.brand ?? "",
    category: p.category,
    summary: p.summary ?? "",
    priceKrw: p.priceKrw === null ? "" : String(p.priceKrw),
    originalPriceKrw: p.originalPriceKrw === null ? "" : String(p.originalPriceKrw),
    stockQty: p.stockQty === null ? "" : String(p.stockQty),
    shippingFeeKrw: String(p.shippingFeeKrw),
    freeShippingOverKrw: String(p.freeShippingOverKrw),
    options: p.options.map((o) => ({
      label: o.label,
      priceDelta: o.priceDelta === 0 ? "" : String(o.priceDelta),
      stock: o.stock === null ? "" : String(o.stock),
    })),
    servingSize: p.nutrition?.servingSize ?? "",
    timing: p.nutrition?.timing ?? "",
    ingredientsText: (p.nutrition?.ingredients ?? []).map((i) => (i.amount ? `${i.name}, ${i.amount}` : i.name)).join("\n"),
    notes: p.nutrition?.notes ?? "",
    detailMd: p.detailMd ?? "",
    images: p.images,
    emoji: p.emoji ?? "",
  };
}

function isZeroStock(p: StoreProductView): boolean {
  if (p.options.length > 0) {
    return p.options.every((o) => {
      const s = o.stock ?? p.stockQty;
      return s !== null && s <= 0;
    });
  }
  return p.stockQty !== null && p.stockQty <= 0;
}

function productStatusBadge(p: StoreProductView): string {
  if (p.status === "active") return "bg-emerald-50 text-emerald-700";
  if (p.status === "soldout") return "bg-slate-200 text-slate-600";
  return "bg-amber-50 text-amber-700";
}

async function apiPost(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch("/api/seller/products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || data.ok !== true) {
    throw new Error(typeof data.error === "string" && data.error ? data.error : "요청을 처리하지 못했습니다.");
  }
  return data;
}

async function apiOrder(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch("/api/seller/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || data.ok !== true) {
    throw new Error(typeof data.error === "string" && data.error ? data.error : "요청을 처리하지 못했습니다.");
  }
  return data;
}

export function SellerCenterView({ memberName }: { memberName: string }) {
  const [data, setData] = useState<SellerOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<"products" | "orders">("products");
  const [form, setForm] = useState<ProductFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [uploading, setUploading] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState("");

  const showToast = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    setToast({ tone, text });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/seller/overview", { cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as Partial<SellerOverview> & { ok?: boolean; error?: string };
      if (!res.ok || json.ok !== true) throw new Error(json.error ?? "판매자 정보를 불러오지 못했습니다.");
      setData({
        seller: json.seller as SellerProfile,
        stats: json.stats as SellerStats,
        products: (json.products ?? []) as StoreProductView[],
        orders: (json.orders ?? []) as SellerOrderView[],
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "판매자 정보를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const stats = data?.stats;
  const products = data?.products ?? [];
  const orders = data?.orders ?? [];

  /* ── 상품 저장 ───────────────────────────────────────────────────────── */
  async function saveProduct() {
    if (!form || saving) return;
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        action: "save",
        id: form.id ?? undefined,
        name: form.name,
        brand: form.brand,
        category: form.category,
        summary: form.summary,
        priceKrw: parsePriceInput(form.priceKrw),
        originalPriceKrw: form.originalPriceKrw.trim() ? parsePriceInput(form.originalPriceKrw) : null,
        stockQty: form.stockQty.trim() ? parsePriceInput(form.stockQty) : null,
        shippingFeeKrw: form.shippingFeeKrw.trim() ? parsePriceInput(form.shippingFeeKrw) : 3000,
        freeShippingOverKrw: form.freeShippingOverKrw.trim() ? parsePriceInput(form.freeShippingOverKrw) : 50000,
        options: form.options
          .filter((o) => o.label.trim())
          .map((o) => ({
            label: o.label.trim(),
            priceDelta: o.priceDelta.trim() ? (parsePriceInput(o.priceDelta) ?? 0) : 0,
            stock: o.stock.trim() ? parsePriceInput(o.stock) : null,
          })),
        nutrition: {
          servingSize: form.servingSize,
          timing: form.timing,
          ingredients: parseIngredientsText(form.ingredientsText),
          notes: form.notes,
        },
        detailMd: form.detailMd,
        images: form.images,
        emoji: form.emoji,
      };
      await apiPost(payload);
      showToast(form.id ? "상품을 수정했어요." : "새 상품을 등록했어요.");
      setForm(null);
      await load(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "상품을 저장하지 못했습니다.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(p: StoreProductView, status: "active" | "soldout" | "hidden") {
    setBusyId(p.id);
    try {
      await apiPost({ action: "setStatus", id: p.id, status });
      showToast(
        status === "active" ? `‘${p.name}’ 판매를 시작했어요.` : status === "soldout" ? `‘${p.name}’ 품절 처리했어요.` : `‘${p.name}’ 숨김 처리했어요.`,
      );
      await load(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "상태를 바꾸지 못했습니다.", "err");
    } finally {
      setBusyId(null);
    }
  }

  async function removeProduct(p: StoreProductView) {
    setBusyId(p.id);
    try {
      await apiPost({ action: "delete", id: p.id });
      showToast(`‘${p.name}’ 상품을 삭제했어요.`);
      setConfirmDeleteId(null);
      await load(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "상품을 삭제하지 못했습니다.", "err");
    } finally {
      setBusyId(null);
    }
  }

  async function uploadImage(file: File) {
    if (!form || uploading) return;
    setUploading(true);
    setFormError(null);
    try {
      // 큰 사진은 브라우저에서 최대 1200px·JPEG 로 줄여 업로드 (기존 게시판 업로드와 같은 용량 제한 2MB)
      const maxEdge = 1200;
      const bitmap = await createImageBitmap(file).catch(() => null);
      let blob: Blob = file;
      if (bitmap) {
        const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, w, h);
          const compressed = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
          if (compressed && compressed.size < file.size) blob = compressed;
        }
      }
      const fd = new FormData();
      fd.append("file", blob, blob === file ? file.name : "product.jpg");
      const res = await fetch("/api/seller/upload", { method: "POST", body: fd });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; url?: string };
      if (!res.ok || json.ok !== true || !json.url) throw new Error(json.error ?? "사진을 올리지 못했습니다.");
      setForm((f) => (f ? { ...f, images: [...f.images, json.url as string].slice(0, 6) } : f));
      showToast("사진을 추가했어요.");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "사진을 올리지 못했습니다.");
    } finally {
      setUploading(false);
    }
  }

  function addImageUrl() {
    const url = imageUrlInput.trim();
    if (!form || !url) return;
    if (!/^https?:\/\//i.test(url)) {
      setFormError("이미지 주소는 http:// 또는 https:// 로 시작해야 해요.");
      return;
    }
    if (form.images.length >= 6) {
      setFormError("이미지는 최대 6장까지 추가할 수 있어요.");
      return;
    }
    setForm({ ...form, images: [...form.images, url] });
    setImageUrlInput("");
    setFormError(null);
  }

  /* ── 렌더 ────────────────────────────────────────────────────────────── */
  if (loading && !data) {
    return (
      <div className="panel mx-auto max-w-3xl px-6 py-16 text-center" data-testid="seller-loading">
        <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" aria-hidden="true" />
        <p className="mt-2 text-[13px] font-bold text-slate-500">판매자 센터를 불러오는 중…</p>
      </div>
    );
  }

  if (loadError && !data) {
    return (
      <div className="panel mx-auto max-w-lg px-6 py-14 text-center" data-testid="seller-load-error">
        <span className="text-[38px]" aria-hidden="true">
          ⚠️
        </span>
        <h1 className="mt-2 text-[16px] font-extrabold text-slate-900">판매자 센터를 열지 못했어요</h1>
        <p className="mt-1 text-[12.5px] text-slate-500">{loadError}</p>
        <button type="button" onClick={() => void load()} className="btn-primary mt-4 !px-4 !py-2.5 !text-[13px]">
          다시 시도
        </button>
      </div>
    );
  }

  if (!data || !stats) return null;
  const seller = data.seller;

  return (
    <div className="space-y-4" data-testid="seller-center" data-tab={tab}>
      {/* 헤더 */}
      <section className="relative overflow-hidden rounded-[1.5rem] border border-blue-900/20 bg-gradient-to-br from-[#0b1b3a] via-[#132f6b] to-[#2563eb] p-4 text-white shadow-[0_20px_50px_-30px_rgba(15,23,42,0.8)] sm:p-6">
        <div className="pointer-events-none absolute -top-20 -right-12 h-52 w-52 rounded-full bg-sky-400/25 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold tracking-[0.2em] text-sky-300">SELLER CENTER</p>
            <h1 className="mt-1 flex flex-wrap items-center gap-2 text-[20px] font-extrabold tracking-tight sm:text-[26px]">
              🏪 {seller.storeName}
              <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-extrabold text-emerald-950">판매자 센터</span>
            </h1>
            <p className="mt-1 text-[12px] text-sky-100/85">
              {memberName} 님 · 판매 중인 상품과 주문을 여기서 관리해요.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href="/shop"
              className="inline-flex h-9 items-center rounded-xl border border-white/25 bg-white/10 px-3 text-[12px] font-extrabold text-white hover:bg-white/20"
            >
              스토어 보기 →
            </Link>
            <button
              type="button"
              onClick={() => {
                setForm({ ...EMPTY_FORM });
                setFormError(null);
              }}
              data-testid="seller-new-product"
              className="inline-flex h-9 items-center rounded-xl bg-emerald-400 px-3 text-[12px] font-extrabold text-emerald-950 hover:bg-emerald-300"
            >
              ＋ 새 상품 등록
            </button>
          </div>
        </div>
      </section>

      {/* 대시보드 통계 */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" data-testid="seller-stats">
        <div className="panel p-3.5" data-testid="seller-stat-products">
          <div className="text-[10.5px] font-bold text-slate-500">내 상품 수</div>
          <div className="mt-1 text-[24px] font-extrabold text-slate-900 tabular-nums">{stats.productCount}</div>
          <div className="mt-0.5 text-[10.5px] font-semibold text-slate-500">판매 중 {stats.activeCount}</div>
        </div>
        <div className="panel p-3.5" data-testid="seller-stat-soldout">
          <div className="text-[10.5px] font-bold text-slate-500">품절 · 숨김</div>
          <div className="mt-1 text-[24px] font-extrabold text-slate-900 tabular-nums">{stats.soldoutCount}</div>
          <div className="mt-0.5 text-[10.5px] font-semibold text-slate-500">숨김 {stats.hiddenCount}</div>
        </div>
        <div className="panel p-3.5" data-testid="seller-stat-neworders">
          <div className="text-[10.5px] font-bold text-slate-500">신규 주문</div>
          <div className="mt-1 text-[24px] font-extrabold text-blue-600 tabular-nums">{stats.newOrderCount}</div>
          <div className="mt-0.5 text-[10.5px] font-semibold text-slate-500">
            준비 {stats.preparingCount} · 발송 {stats.shippedCount}
          </div>
        </div>
        <div className="panel p-3.5" data-testid="seller-stat-revenue">
          <div className="text-[10.5px] font-bold text-slate-500">매출 합계</div>
          <div className="mt-1 text-[20px] font-extrabold text-emerald-700 tabular-nums">{formatWon(stats.revenueKrw)}</div>
          <div className="mt-0.5 text-[10.5px] font-semibold text-slate-500">결제 확인된 주문 기준</div>
        </div>
      </section>

      {/* 탭 */}
      <div className="flex items-center gap-1.5 rounded-2xl border border-sky-100 bg-white p-1" role="tablist" aria-label="판매자 센터 탭">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "products"}
          onClick={() => setTab("products")}
          data-testid="seller-tab-products"
          className={`flex-1 rounded-xl px-3 py-2 text-[12.5px] font-extrabold transition ${
            tab === "products" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-sky-50"
          }`}
        >
          📦 상품 관리 ({products.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "orders"}
          onClick={() => setTab("orders")}
          data-testid="seller-tab-orders"
          className={`flex-1 rounded-xl px-3 py-2 text-[12.5px] font-extrabold transition ${
            tab === "orders" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-sky-50"
          }`}
        >
          🚚 주문·배송 ({orders.length})
          {stats.newOrderCount > 0 ? (
            <span className={`ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] ${tab === "orders" ? "bg-white/25 text-white" : "bg-blue-600 text-white"}`}>
              {stats.newOrderCount}
            </span>
          ) : null}
        </button>
      </div>

      {/* ── 상품 관리 ─────────────────────────────────────────────────── */}
      {tab === "products" ? (
        <section className="space-y-2.5" data-testid="seller-products">
          {products.length === 0 ? (
            <div className="panel px-6 py-12 text-center" data-testid="seller-products-empty">
              <span className="text-[38px]" aria-hidden="true">
                📦
              </span>
              <p className="mt-2 text-[13.5px] font-extrabold text-slate-700">아직 등록한 상품이 없어요.</p>
              <p className="mt-1 text-[12px] text-slate-500">아미노산·에너지젤·러닝기어 첫 상품을 등록해 보세요.</p>
              <button
                type="button"
                onClick={() => {
                  setForm({ ...EMPTY_FORM });
                  setFormError(null);
                }}
                className="btn-primary mt-4 !px-5 !py-2.5 !text-[13px]"
              >
                ＋ 새 상품 등록
              </button>
            </div>
          ) : (
            <ul className="space-y-2">
              {products.map((p) => (
                <li key={p.id} data-testid={`seller-product-${p.id}`} className="panel p-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-[#eaf4ff] to-[#f7fbff]">
                      {p.coverImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.coverImage} alt={p.name} className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-[28px]" aria-hidden="true">
                          {p.emoji || storeCategoryEmoji(p.category)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="rounded-full bg-sky-50 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-600">
                          {storeCategoryEmoji(p.category)} {p.categoryLabel}
                        </span>
                        <span className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold ${productStatusBadge(p)}`} data-testid="seller-product-status">
                          {PRODUCT_STATUS_LABEL[p.status]}
                        </span>
                        {p.discountPct > 0 ? (
                          <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[9.5px] font-extrabold text-red-500">
                            {p.discountPct}% 할인
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 truncate text-[13px] font-extrabold text-slate-900">{p.name}</p>
                      <p className="mt-0.5 text-[11.5px] font-bold text-slate-600">
                        {formatWon(p.priceKrw)}
                        <span className="ml-1.5 font-semibold text-slate-400">
                          · 재고 {p.stockQty === null ? "무제한" : p.stockQty === 0 ? "0 (품절)" : `${p.stockQty}개`}
                          {p.options.length > 0 ? ` · 옵션 ${p.options.length}개` : ""}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setForm(formFromProduct(p));
                        setFormError(null);
                      }}
                      data-testid={`seller-product-edit-${p.id}`}
                      className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-blue-700 hover:bg-blue-50"
                    >
                      ✏️ 수정
                    </button>
                    {p.status === "active" ? (
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => void changeStatus(p, "soldout")}
                        data-testid={`seller-product-soldout-${p.id}`}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                      >
                        품절로
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => void changeStatus(p, isZeroStock(p) ? "soldout" : "active")}
                        data-testid={`seller-product-activate-${p.id}`}
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        {p.status === "hidden" ? "노출" : "판매 재개"}
                      </button>
                    )}
                    {p.status !== "hidden" ? (
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => void changeStatus(p, "hidden")}
                        data-testid={`seller-product-hide-${p.id}`}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-500 hover:bg-slate-50 disabled:opacity-50"
                      >
                        숨김
                      </button>
                    ) : null}
                    {p.status !== "hidden" ? (
                      <Link
                        href={`/shop/${p.id}`}
                        target="_blank"
                        className="rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-sky-50"
                      >
                        상품 페이지 ↗
                      </Link>
                    ) : null}
                    <span className="flex-1" />
                    {confirmDeleteId === p.id ? (
                      <span className="inline-flex items-center gap-1" data-testid="seller-product-delete-confirm">
                        <span className="text-[11px] font-bold text-red-600">삭제할까요?</span>
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void removeProduct(p)}
                          className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                          삭제
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600"
                        >
                          취소
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(p.id)}
                        data-testid={`seller-product-delete-${p.id}`}
                        className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-50"
                      >
                        삭제
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* ── 주문·배송 ─────────────────────────────────────────────────── */}
      {tab === "orders" ? (
        <section className="space-y-3" data-testid="seller-orders">
          {orders.length === 0 ? (
            <div className="panel px-6 py-12 text-center" data-testid="seller-orders-empty">
              <span className="text-[38px]" aria-hidden="true">
                🚚
              </span>
              <p className="mt-2 text-[13.5px] font-extrabold text-slate-700">아직 주문이 없어요.</p>
              <p className="mt-1 text-[12px] text-slate-500">상품이 판매되면 여기에서 주문 확인·운송장 입력을 할 수 있어요.</p>
            </div>
          ) : (
            orders.map((o) => (
              <SellerOrderCard
                key={o.orderId}
                order={o}
                onChanged={async () => {
                  await load(true);
                }}
                showToast={showToast}
              />
            ))
          )}
        </section>
      ) : null}

      {/* ── 상품 등록/수정 모달 ──────────────────────────────────────── */}
      {form ? (
        <div className="fixed inset-0 z-[78] flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="상품 등록·수정" data-testid="seller-product-form-modal">
          <div className="relative flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-[0_26px_70px_-22px_rgba(15,23,42,0.6)] sm:max-h-[90dvh] sm:rounded-3xl">
            <div className="flex shrink-0 items-center justify-between border-b border-sky-100 px-4 py-3">
              <h2 className="text-[15px] font-extrabold text-slate-900">{form.id ? "✏️ 상품 수정" : "＋ 새 상품 등록"}</h2>
              <button
                type="button"
                onClick={() => setForm(null)}
                data-testid="seller-product-form-close"
                aria-label="닫기"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 text-slate-500 hover:bg-sky-50"
              >
                ✕
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-3.5">
              {/* 카테고리 */}
              <div>
                <span className="text-[11px] font-bold text-slate-500">카테고리 *</span>
                <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {STORE_CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setForm({ ...form, category: c.id })}
                      aria-pressed={form.category === c.id}
                      data-testid={`seller-form-category-${c.id}`}
                      className={`rounded-xl border px-2 py-2 text-[11.5px] font-extrabold transition ${
                        form.category === c.id
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-sky-200 bg-white text-slate-600 hover:bg-sky-50"
                      }`}
                    >
                      {c.emoji} {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-[1fr_160px]">
                <label className="block">
                  <span className="text-[11px] font-bold text-slate-500">상품명 *</span>
                  <input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="예: BCAA 3000 아미노산 자몽맛 30포"
                    data-testid="seller-form-name"
                    className="field mt-1 !py-2.5 !text-[13px]"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-bold text-slate-500">브랜드</span>
                  <input
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    placeholder="예: CrewOne Lab"
                    data-testid="seller-form-brand"
                    className="field mt-1 !py-2.5 !text-[13px]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[11px] font-bold text-slate-500">한 줄 요약 (선택)</span>
                <input
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  placeholder="예: 러닝 후 30분, 빠른 회복을 위한 아미노산"
                  data-testid="seller-form-summary"
                  className="field mt-1 !py-2.5 !text-[13px]"
                />
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="text-[11px] font-bold text-slate-500">판매가 (원) *</span>
                  <input
                    value={form.priceKrw}
                    onChange={(e) => setForm({ ...form, priceKrw: e.target.value.replace(/[^0-9]/g, "") })}
                    placeholder="25000"
                    inputMode="numeric"
                    data-testid="seller-form-price"
                    className="field mt-1 !py-2.5 !text-[13px] tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-bold text-slate-500">정상가 (원)</span>
                  <input
                    value={form.originalPriceKrw}
                    onChange={(e) => setForm({ ...form, originalPriceKrw: e.target.value.replace(/[^0-9]/g, "") })}
                    placeholder="32000"
                    inputMode="numeric"
                    data-testid="seller-form-original-price"
                    className="field mt-1 !py-2.5 !text-[13px] tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-bold text-slate-500">재고 (비우면 무제한)</span>
                  <input
                    value={form.stockQty}
                    onChange={(e) => setForm({ ...form, stockQty: e.target.value.replace(/[^0-9]/g, "") })}
                    placeholder="50"
                    inputMode="numeric"
                    data-testid="seller-form-stock"
                    className="field mt-1 !py-2.5 !text-[13px] tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-bold text-slate-500">배송비 (원)</span>
                  <input
                    value={form.shippingFeeKrw}
                    onChange={(e) => setForm({ ...form, shippingFeeKrw: e.target.value.replace(/[^0-9]/g, "") })}
                    inputMode="numeric"
                    data-testid="seller-form-shipping"
                    className="field mt-1 !py-2.5 !text-[13px] tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-bold text-slate-500">무료배송 기준 (원)</span>
                  <input
                    value={form.freeShippingOverKrw}
                    onChange={(e) => setForm({ ...form, freeShippingOverKrw: e.target.value.replace(/[^0-9]/g, "") })}
                    inputMode="numeric"
                    data-testid="seller-form-free-over"
                    className="field mt-1 !py-2.5 !text-[13px] tabular-nums"
                  />
                </label>
              </div>

              {/* 옵션 */}
              <div className="rounded-2xl border border-sky-100 bg-[#f7fbff] p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[12px] font-extrabold text-slate-800">옵션 (맛 · 용량 · 사이즈)</p>
                    <p className="text-[10.5px] text-slate-500">비워 두면 단일 상품으로 판매해요.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, options: [...form.options, { label: "", priceDelta: "", stock: "" }] })}
                    data-testid="seller-form-add-option"
                    className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-blue-700 hover:bg-blue-50"
                  >
                    ＋ 옵션 추가
                  </button>
                </div>
                {form.options.length > 0 ? (
                  <div className="mt-2 space-y-1.5">
                    {form.options.map((o, i) => (
                      <div key={i} className="grid grid-cols-[1fr_84px_72px_30px] gap-1.5" data-testid={`seller-form-option-row-${i}`}>
                        <input
                          value={o.label}
                          onChange={(e) => {
                            const next = [...form.options];
                            next[i] = { ...next[i], label: e.target.value };
                            setForm({ ...form, options: next });
                          }}
                          placeholder="예: 레몬맛 30포"
                          data-testid={`seller-form-option-label-${i}`}
                          className="rounded-lg border border-sky-200 bg-white px-2 py-1.5 text-[12px] outline-none focus:border-blue-400"
                        />
                        <input
                          value={o.priceDelta}
                          onChange={(e) => {
                            const next = [...form.options];
                            next[i] = { ...next[i], priceDelta: e.target.value.replace(/[^0-9-]/g, "") };
                            setForm({ ...form, options: next });
                          }}
                          placeholder="추가금"
                          inputMode="numeric"
                          data-testid={`seller-form-option-delta-${i}`}
                          className="rounded-lg border border-sky-200 bg-white px-2 py-1.5 text-[12px] tabular-nums outline-none focus:border-blue-400"
                        />
                        <input
                          value={o.stock}
                          onChange={(e) => {
                            const next = [...form.options];
                            next[i] = { ...next[i], stock: e.target.value.replace(/[^0-9]/g, "") };
                            setForm({ ...form, options: next });
                          }}
                          placeholder="재고"
                          inputMode="numeric"
                          data-testid={`seller-form-option-stock-${i}`}
                          className="rounded-lg border border-sky-200 bg-white px-2 py-1.5 text-[12px] tabular-nums outline-none focus:border-blue-400"
                        />
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, options: form.options.filter((_, idx) => idx !== i) })}
                          aria-label="옵션 삭제"
                          data-testid={`seller-form-option-remove-${i}`}
                          className="rounded-lg border border-red-200 bg-white text-[13px] font-bold text-red-500 hover:bg-red-50"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* 영양 · 섭취 가이드 */}
              <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-[#0b1b3a] to-[#1e40af] p-3 text-white">
                <p className="text-[12px] font-extrabold">🧬 영양 · 섭취 가이드 <span className="font-semibold text-sky-200/80">(아미노산·보충제·에너지젤 상세에 표시)</span></p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[10.5px] font-bold text-sky-200">1회 제공량</span>
                    <input
                      value={form.servingSize}
                      onChange={(e) => setForm({ ...form, servingSize: e.target.value })}
                      placeholder="예: 1포(10g)"
                      data-testid="seller-form-serving"
                      className="mt-1 w-full rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[12px] text-white placeholder:text-sky-200/50 outline-none focus:border-sky-300"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] font-bold text-sky-200">섭취 타이밍</span>
                    <input
                      value={form.timing}
                      onChange={(e) => setForm({ ...form, timing: e.target.value })}
                      placeholder="예: 러닝 전후 30분"
                      data-testid="seller-form-timing"
                      className="mt-1 w-full rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[12px] text-white placeholder:text-sky-200/50 outline-none focus:border-sky-300"
                    />
                  </label>
                </div>
                <label className="mt-2 block">
                  <span className="text-[10.5px] font-bold text-sky-200">주요 성분 (한 줄에 하나: 성분명, 함량)</span>
                  <textarea
                    value={form.ingredientsText}
                    onChange={(e) => setForm({ ...form, ingredientsText: e.target.value })}
                    rows={3}
                    placeholder={"BCAA 3,000mg\nL-글루타민 1,000mg\n나트륨 300mg"}
                    data-testid="seller-form-ingredients"
                    className="mt-1 w-full rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[12px] text-white placeholder:text-sky-200/50 outline-none focus:border-sky-300"
                  />
                </label>
                <label className="mt-2 block">
                  <span className="text-[10.5px] font-bold text-sky-200">주의사항 · 메모</span>
                  <input
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="예: 하루 2회, 물 300ml와 함께"
                    data-testid="seller-form-notes"
                    className="mt-1 w-full rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[12px] text-white placeholder:text-sky-200/50 outline-none focus:border-sky-300"
                  />
                </label>
              </div>

              {/* 이미지 */}
              <div className="rounded-2xl border border-sky-100 p-3">
                <p className="text-[12px] font-extrabold text-slate-800">상품 이미지 <span className="font-semibold text-slate-400">(최대 6장 · 첫 장이 대표 사진)</span></p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {form.images.map((url, i) => (
                    <div key={url} className="relative h-20 w-20 overflow-hidden rounded-xl border border-sky-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, images: form.images.filter((_, idx) => idx !== i) })}
                        aria-label="이미지 삭제"
                        className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/70 text-[10px] font-bold text-white"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  {form.images.length < 6 ? (
                    <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-sky-200 text-[10.5px] font-bold text-slate-500 hover:bg-sky-50">
                      {uploading ? "올리는 중…" : "📷 사진 추가"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        data-testid="seller-form-image-file"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (file) void uploadImage(file);
                        }}
                      />
                    </label>
                  ) : null}
                </div>
                <div className="mt-2 flex gap-1.5">
                  <input
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="또는 이미지 주소(URL) 입력"
                    data-testid="seller-form-image-url"
                    className="field !py-2 !text-[12px]"
                  />
                  <button
                    type="button"
                    onClick={addImageUrl}
                    data-testid="seller-form-image-url-add"
                    className="shrink-0 rounded-lg border border-sky-200 bg-white px-2.5 text-[11.5px] font-extrabold text-blue-700 hover:bg-sky-50"
                  >
                    추가
                  </button>
                </div>
              </div>

              {/* 상세 설명 */}
              <label className="block">
                <span className="text-[11px] font-bold text-slate-500">상세 설명 (줄바꿈 · ## 제목 · - 목록 · **굵게** 지원)</span>
                <textarea
                  value={form.detailMd}
                  onChange={(e) => setForm({ ...form, detailMd: e.target.value })}
                  rows={5}
                  placeholder={"## BCAA 3000 아미노산\n- 빠른 회복을 위한 2:1:1 배합\n- 인공색소 무첨가\n\n> 러닝 후 30분 이내 섭취를 권장합니다."}
                  data-testid="seller-form-detail"
                  className="field mt-1 !py-2.5 !text-[13px]"
                />
              </label>

              {formError ? (
                <p role="alert" data-testid="seller-form-error" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-bold text-red-600">
                  {formError}
                </p>
              ) : null}
            </div>

            <div className="flex shrink-0 gap-2 border-t border-sky-100 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
              <button type="button" onClick={() => setForm(null)} disabled={saving} className="btn-ghost flex-1 !py-2.5 !text-[13px]">
                취소
              </button>
              <button
                type="button"
                onClick={() => void saveProduct()}
                disabled={saving || uploading}
                data-testid="seller-form-submit"
                className="btn-primary flex-[2] !py-2.5 !text-[13px]"
              >
                {saving ? "저장 중…" : form.id ? "상품 수정 저장" : "상품 등록"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 토스트 */}
      {toast ? (
        <div
          data-testid="seller-toast"
          className={`pointer-events-none fixed bottom-5 left-1/2 z-[95] -translate-x-1/2 rounded-full px-4 py-2 text-[12.5px] font-extrabold text-white shadow-lg ${
            toast.tone === "ok" ? "bg-slate-900" : "bg-red-600"
          }`}
        >
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}

/* ── 판매자 주문 카드 ─────────────────────────────────────────────────────── */

function paymentChip(order: SellerOrderView): string {
  if (order.paymentStatus === "paid") return "bg-emerald-50 text-emerald-700";
  if (order.paymentStatus === "pending") return "bg-amber-50 text-amber-700";
  return "bg-red-50 text-red-600";
}

function SellerOrderCard({
  order,
  onChanged,
  showToast,
}: {
  order: SellerOrderView;
  onChanged: () => Promise<void>;
  showToast: (text: string, tone?: "ok" | "err") => void;
}) {
  const [marking, setMarking] = useState(false);
  const isBankWaiting = order.paymentMethod === "bank_transfer" && order.paymentStatus !== "paid" && order.orderStatus !== "canceled";

  async function markPaid() {
    if (marking) return;
    setMarking(true);
    try {
      await apiOrder({ action: "markPaid", orderId: order.orderId });
      showToast("입금을 확인했어요. 이제 상품 준비를 시작하세요.");
      await onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "입금 확인에 실패했습니다.", "err");
    } finally {
      setMarking(false);
    }
  }

  return (
    <article
      className="panel overflow-hidden"
      data-testid={`seller-order-${order.orderNo}`}
      data-order-no={order.orderNo}
      data-payment-status={order.paymentStatus}
      data-order-status={order.orderStatus}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 bg-[#f7fbff] px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[13px] font-extrabold tracking-wide text-blue-700" data-testid="seller-order-no">
              {order.orderNo}
            </span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${paymentChip(order)}`} data-testid="seller-order-payment">
              {order.paymentStatusLabel}
            </span>
            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-700" data-testid="seller-order-status">
              {order.orderStatusLabel}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
            {new Date(order.createdAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} · {order.paymentMethodLabel}
          </p>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-bold text-slate-500">내 상품 합계</div>
          <div className="text-[14px] font-extrabold text-slate-900 tabular-nums">{formatWon(order.mySubtotalKrw)}</div>
        </div>
      </div>

      <div className="space-y-2.5 px-4 py-3">
        {/* 배송지 */}
        <div className="rounded-xl bg-[#f7fbff] px-3 py-2 text-[11.5px] font-semibold leading-relaxed text-slate-600">
          <span className="font-extrabold text-slate-800">🚚 {order.receiverName}</span> · {order.receiverPhone}
          <br />
          {order.zipCode ? `(${order.zipCode}) ` : ""}
          {order.address1} {order.address2 ?? ""}
          {order.deliveryMemo ? (
            <>
              <br />
              <span className="text-blue-700">메모: {order.deliveryMemo}</span>
            </>
          ) : null}
        </div>

        {isBankWaiting ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2" data-testid="seller-order-bank-waiting">
            <p className="text-[11.5px] font-bold text-amber-800">🏦 무통장입금 입금 대기 중이에요. 입금을 확인하면 눌러 주세요.</p>
            <button
              type="button"
              onClick={() => void markPaid()}
              disabled={marking}
              data-testid="seller-order-mark-paid"
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11.5px] font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {marking ? "처리 중…" : "입금 확인"}
            </button>
          </div>
        ) : null}

        {/* 내 상품 목록 */}
        <ul className="space-y-2">
          {order.items.map((it) => (
            <SellerOrderItemRow key={it.id} item={it} onChanged={onChanged} showToast={showToast} />
          ))}
        </ul>
      </div>
    </article>
  );
}

function SellerOrderItemRow({
  item,
  onChanged,
  showToast,
}: {
  item: SellerOrderView["items"][number];
  onChanged: () => Promise<void>;
  showToast: (text: string, tone?: "ok" | "err") => void;
}) {
  const defaultNext: "preparing" | "shipped" | "delivered" =
    item.fulfillmentStatus === "placed"
      ? "preparing"
      : item.fulfillmentStatus === "delivered"
        ? "delivered"
        : item.fulfillmentStatus === "shipped"
          ? "delivered"
          : "shipped";
  const [status, setStatus] = useState<"preparing" | "shipped" | "delivered">(defaultNext);
  const [carrier, setCarrier] = useState(item.carrier ?? CARRIERS[0]);
  const [trackingNo, setTrackingNo] = useState(item.trackingNo ?? "");
  const [saving, setSaving] = useState(false);

  const needsTracking = status === "shipped" || status === "delivered";

  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      await apiOrder({
        action: "updateItem",
        itemId: item.id,
        fulfillmentStatus: status,
        carrier: needsTracking ? carrier : "",
        trackingNo: needsTracking ? trackingNo.trim() : "",
      });
      showToast(status === "preparing" ? "준비 중으로 바꿨어요." : status === "shipped" ? "발송 처리와 운송장을 저장했어요." : "배송 완료 처리했어요.");
      await onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "저장하지 못했습니다.", "err");
    } finally {
      setSaving(false);
    }
  }

  const statusChip =
    item.fulfillmentStatus === "delivered"
      ? "bg-emerald-50 text-emerald-700"
      : item.fulfillmentStatus === "shipped"
        ? "bg-blue-600 text-white"
        : item.fulfillmentStatus === "preparing"
          ? "bg-blue-50 text-blue-700"
          : "bg-sky-50 text-slate-600";

  return (
    <li
      className="rounded-2xl border border-sky-100 bg-white p-3"
      data-testid={`seller-order-item-${item.id}`}
      data-fulfillment-status={item.fulfillmentStatus}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[12.5px] font-extrabold text-slate-900">{item.title}</p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
            {item.optionLabel ? `${item.optionLabel} · ` : ""}
            {formatWon(item.unitPriceKrw)} × {item.qty}개
          </p>
        </div>
        <div className="shrink-0 text-right">
          <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold ${statusChip}`} data-testid="seller-item-status">
            {FULFILLMENT_STATUS_LABEL[item.fulfillmentStatus]}
          </span>
          <div className="mt-1 text-[12px] font-extrabold text-slate-900 tabular-nums">{formatWon(item.lineTotalKrw)}</div>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-[110px_1fr_auto]">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as "preparing" | "shipped" | "delivered")}
          aria-label="배송 상태"
          data-testid="seller-item-status-select"
          className="rounded-lg border border-sky-200 bg-white px-2 py-1.5 text-[12px] font-bold text-slate-700"
        >
          <option value="preparing">준비 중</option>
          <option value="shipped">발송 완료</option>
          <option value="delivered">배송 완료</option>
        </select>
        <select
          value={carrier}
          onChange={(e) => setCarrier(e.target.value)}
          aria-label="택배사"
          disabled={!needsTracking}
          data-testid="seller-item-carrier-select"
          className="rounded-lg border border-sky-200 bg-white px-2 py-1.5 text-[12px] font-bold text-slate-700 disabled:opacity-50"
        >
          {CARRIERS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          value={trackingNo}
          onChange={(e) => setTrackingNo(e.target.value)}
          placeholder="운송장 번호"
          disabled={!needsTracking}
          inputMode="text"
          data-testid="seller-item-tracking-input"
          className="col-span-2 rounded-lg border border-sky-200 bg-white px-2 py-1.5 font-mono text-[12px] text-slate-800 outline-none focus:border-blue-400 disabled:opacity-50 sm:col-span-1 sm:w-40"
        />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-[10.5px] text-slate-400">
          {item.trackingNo ? `저장된 운송장: ${item.carrier ?? "택배"} ${item.trackingNo}` : "발송 완료로 바꾸면 택배사·운송장이 저장됩니다."}
        </p>
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          data-testid="seller-item-save"
          className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-[11.5px] font-extrabold text-white hover:bg-slate-700 disabled:opacity-50"
        >
          {saving ? "저장 중…" : "저장"}
        </button>
      </div>
    </li>
  );
}

/** 목록에서 쓰는 타입 재노출(타입 전용) */
export type { StoreOrderView };
