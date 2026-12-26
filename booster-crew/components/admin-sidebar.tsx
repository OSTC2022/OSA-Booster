"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { AdminQuickAccessPanel } from "@/components/admin-quick-access";
import { ConfirmDeleteModal } from "@/components/confirm-delete-modal";
import { ProofImageLink } from "@/components/proof-image-link";
import { SeasonEditModal, type SeasonEditTarget } from "@/components/season-edit-modal";
import type { QuickSummary } from "@/lib/admin-quick-access";
import { officialDistanceLabel } from "@/lib/official-records";
import {
  COUPON_CONDITIONS,
  SHOP_CATEGORIES,
  couponConditionLabel,
  shopCategoryLabel,
  type ShopCouponRules,
} from "@/lib/shop";

type SidebarTab = "pending" | "members" | "battle" | "records" | "shop" | "inquiries" | "links";

type OverviewCrew = {
  id: string;
  name: string;
  color: string;
  approvalStatus: string;
  pending: boolean;
  joined: boolean;
  totalKm: number;
  avgPerMemberKm: number;
  memberCount: number;
  baseRank: number | null;
  hidden: boolean;
  rankOverride: number | null;
  note: string | null;
};

type OverviewRecord = {
  id: string;
  memberName: string;
  crewName: string;
  distance: string;
  distanceLabel: string;
  timeLabel: string;
  raceName: string;
  raceDateLabel: string;
  proofUrl: string | null;
  proofImageUrl: string | null;
  ageGroup: string;
  status: "active" | "deleted";
  deleteReason: string | null;
  createdAt: string;
};

type OverviewProduct = {
  id: string;
  name: string;
  brand: string | null;
  category: string;
  summary: string | null;
  description: string | null;
  price_text: string | null;
  image_url: string | null;
  emoji: string | null;
  purchase_url: string | null;
  purchase_label: string | null;
  is_partner: boolean;
  is_featured: boolean;
  is_hidden: boolean;
  coupon_rate: number | null;
  coupon_condition: string | null;
  coupon_code: string | null;
  sort_order: number;
  /** 060 — 판매자 상품(crew_sellers.id). null 이면 공식 스토어 상품 */
  seller_id?: string | null;
  price_krw?: number | null;
  status?: string | null;
};

type OverviewSeller = {
  id: string;
  memberId: string;
  memberName: string;
  memberEmail: string | null;
  memberPhone: string | null;
  storeName: string;
  status: "active" | "suspended";
  csContact: string | null;
  bio: string | null;
  bankName: string | null;
  bankAccount: string | null;
  bankHolder: string | null;
  createdAt: string;
};

type OverviewOfficialBank = { bankName: string; bankAccount: string; bankHolder: string };

type OverviewInquiry = {
  id: string;
  companyName: string;
  contactName: string;
  contactInfo: string;
  inquiryType: string;
  message: string;
  status: string;
  createdAt: string;
};

type OverviewSeason = {
  id: string;
  name: string;
  phase: string | null;
  status: string;
  startDate: string;
  endDate: string;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  isCurrent: boolean;
};

type Overview = {
  season: {
    id: string;
    name: string;
    phase: string | null;
    prize: { badge: string; title: string; body: string };
  } | null;
  seasons?: OverviewSeason[];
  crews: OverviewCrew[];
  records: OverviewRecord[];
  products: OverviewProduct[];
  couponRules: ShopCouponRules;
  betaInstantCrewApproval: boolean;
  inquiries?: OverviewInquiry[];
  sellers?: OverviewSeller[];
  officialBank?: OverviewOfficialBank;
};

type ProductForm = {
  id: string;
  name: string;
  brand: string;
  category: string;
  summary: string;
  description: string;
  priceText: string;
  imageUrl: string;
  emoji: string;
  purchaseUrl: string;
  purchaseLabel: string;
  isPartner: boolean;
  isFeatured: boolean;
  isHidden: boolean;
  couponRate: string;
  couponCondition: string;
  couponCode: string;
  sortOrder: string;
};

const EMPTY_PRODUCT: ProductForm = {
  id: "",
  name: "",
  brand: "",
  category: "gear",
  summary: "",
  description: "",
  priceText: "",
  imageUrl: "",
  emoji: "🎽",
  purchaseUrl: "",
  purchaseLabel: "구매하기",
  isPartner: false,
  isFeatured: false,
  isHidden: false,
  couponRate: "",
  couponCondition: "",
  couponCode: "",
  sortOrder: "100",
};

const PHASE_LABEL: Record<string, string> = { active: "진행 중", scheduled: "시작 전", ended: "종료" };

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit" }).format(d);
}

export function AdminSidebar() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<SidebarTab>("battle");
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  // 가입 승인·총회원 탭 배지 (관리자 빠른 메뉴 API 재사용) — 모바일 드로어에서 탭을 다시 누르면 본문을 새로 마운트해 재조회
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [totalMembers, setTotalMembers] = useState<number | null>(null);
  const [panelKey, setPanelKey] = useState(0);

  // 경품 배너 폼
  const [prizeBadge, setPrizeBadge] = useState("");
  const [prizeTitle, setPrizeTitle] = useState("");
  const [prizeBody, setPrizeBody] = useState("");
  // 순위 조정 입력값 (크루별)
  const [rankInputs, setRankInputs] = useState<Record<string, string>>({});
  // 공식기록 삭제 사유 입력
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  // 안전 삭제("삭제" 입력 필수) · 시즌 수정 모달
  const [confirmCrew, setConfirmCrew] = useState<OverviewCrew | null>(null);
  const [confirmSeason, setConfirmSeason] = useState<OverviewSeason | null>(null);
  const [editSeason, setEditSeason] = useState<SeasonEditTarget | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const postErrorRef = useRef<string | null>(null);
  // 스토어 상품 폼 + 쿠폰 규칙 폼
  const [productForm, setProductForm] = useState<ProductForm>(EMPTY_PRODUCT);
  // 판매자(셀러) 관리 — 상점명·상태 편집 / 회원 검색 후 지정 / 공식 무통장 계좌
  const [sellerEdits, setSellerEdits] = useState<Record<string, { storeName: string; status: string }>>({});
  const [sellerQuery, setSellerQuery] = useState("");
  const [sellerResults, setSellerResults] = useState<
    { id: string; name: string; username: string; email: string; phone: string }[] | null
  >(null);
  const [sellerSearching, setSellerSearching] = useState(false);
  const [bankForm, setBankForm] = useState<OverviewOfficialBank>({ bankName: "", bankAccount: "", bankHolder: "" });
  const [couponForm, setCouponForm] = useState({
    topCrewCount: "3",
    topCrewCode: "CREWONE20",
    activeKm: "30",
    activeDays: "30",
    activeCode: "CREWONE10",
  });

  const loadQuickCounts = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/quick-access/summary", { cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        summary?: { pendingCount?: number };
        totalMembers?: number;
      };
      if (!res.ok || json.ok !== true) return;
      setPendingCount(typeof json.summary?.pendingCount === "number" ? json.summary.pendingCount : 0);
      setTotalMembers(typeof json.totalMembers === "number" ? json.totalMembers : 0);
    } catch {
      // 배지 수 조회 실패는 조용히 — 탭 본문은 그대로 사용할 수 있다
    }
  }, []);

  const handleQuickSummary = useCallback((summary: QuickSummary) => {
    setPendingCount(summary.pendingCount);
  }, []);

  function selectTab(next: SidebarTab) {
    setMessage(null);
    if (next === tab) {
      if (next === "pending" || next === "members") setPanelKey((k) => k + 1);
      return;
    }
    setTab(next);
    if (next === "pending" || next === "members") {
      setPanelKey((k) => k + 1);
      void loadQuickCounts();
    }
  }

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        // 삭제 확인·시즌 수정 모달이 열려 있으면 Escape 는 모달만 닫는다(사이드바는 유지)
        if (confirmCrew || confirmSeason || editSeason) return;
        setOpen(false);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, confirmCrew, confirmSeason, editSeason]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as Partial<Overview> & { ok?: boolean; error?: string };
      if (!res.ok || json.ok !== true) {
        throw new Error(json.error ?? "운영자 정보를 불러오지 못했습니다.");
      }
      const next = json as Overview;
      setData(next);
      setPrizeBadge(next.season?.prize.badge ?? "");
      setPrizeTitle(next.season?.prize.title ?? "");
      setPrizeBody(next.season?.prize.body ?? "");
      const ranks: Record<string, string> = {};
      for (const c of next.crews) ranks[c.id] = c.rankOverride ? String(c.rankOverride) : "";
      setRankInputs(ranks);
      setCouponForm({
        topCrewCount: String(next.couponRules.topCrewCount),
        topCrewCode: next.couponRules.topCrewCode,
        activeKm: String(next.couponRules.activeKm),
        activeDays: String(next.couponRules.activeDays),
        activeCode: next.couponRules.activeCode,
      });
      const edits: Record<string, { storeName: string; status: string }> = {};
      for (const s of next.sellers ?? []) edits[s.id] = { storeName: s.storeName, status: s.status };
      setSellerEdits(edits);
      if (next.officialBank) {
        setBankForm({
          bankName: next.officialBank.bankName ?? "",
          bankAccount: next.officialBank.bankAccount ?? "",
          bankHolder: next.officialBank.bankHolder ?? "",
        });
      }
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "불러오지 못했습니다." });
    } finally {
      setLoading(false);
    }
  }, []);

  async function post(url: string, body: Record<string, unknown>, okText: string) {
    setBusy(String(body.action ?? "req"));
    setMessage(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || json.ok !== true) {
        throw new Error(json.error ?? "요청을 처리하지 못했습니다.");
      }
      await load();
      postErrorRef.current = null;
      setMessage({ type: "ok", text: okText });
      router.refresh();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "오류가 발생했습니다.";
      postErrorRef.current = msg;
      setMessage({ type: "err", text: msg });
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function confirmDeleteCrew() {
    if (!confirmCrew) return;
    setModalError(null);
    const ok = await post(
      "/api/admin/crews",
      { action: "delete", crewId: confirmCrew.id, confirmName: confirmCrew.name },
      `[${confirmCrew.name}] 크루를 삭제했습니다.`,
    );
    if (ok) setConfirmCrew(null);
    else setModalError(postErrorRef.current ?? "크루를 삭제하지 못했습니다.");
  }

  async function confirmDeleteSeason() {
    if (!confirmSeason) return;
    setModalError(null);
    setBusy(`season-delete-${confirmSeason.id}`);
    try {
      const res = await fetch(`/api/admin/seasons/${encodeURIComponent(confirmSeason.id)}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || json.ok !== true) {
        throw new Error(json.error ?? "시즌을 삭제하지 못했습니다.");
      }
      await load();
      setMessage({ type: "ok", text: `[${confirmSeason.name}] 시즌을 삭제했습니다.` });
      setConfirmSeason(null);
      router.refresh();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "시즌을 삭제하지 못했습니다.");
    } finally {
      setBusy(null);
    }
  }

  function editProduct(p: OverviewProduct) {
    setProductForm({
      id: p.id,
      name: p.name,
      brand: p.brand ?? "",
      category: p.category,
      summary: p.summary ?? "",
      description: p.description ?? "",
      priceText: p.price_text ?? "",
      imageUrl: p.image_url ?? "",
      emoji: p.emoji ?? "",
      purchaseUrl: p.purchase_url ?? "",
      purchaseLabel: p.purchase_label ?? "",
      isPartner: p.is_partner,
      isFeatured: p.is_featured,
      isHidden: p.is_hidden,
      couponRate: p.coupon_rate ? String(p.coupon_rate) : "",
      couponCondition: p.coupon_condition ?? "",
      couponCode: p.coupon_code ?? "",
      sortOrder: String(p.sort_order ?? 100),
    });
    setMessage(null);
  }

  async function searchSellerCandidates() {
    setSellerSearching(true);
    try {
      const res = await fetch(
        `/api/admin/quick-access/members?q=${encodeURIComponent(sellerQuery.trim())}&limit=8&offset=0`,
        { cache: "no-store" },
      );
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        members?: { id: string; name: string; username?: string; email?: string | null; phone?: string | null }[];
      };
      if (res.ok && json.ok === true) {
        setSellerResults(
          (json.members ?? []).map((m) => ({
            id: m.id,
            name: m.name,
            username: m.username ?? "",
            email: m.email ?? "",
            phone: m.phone ?? "",
          })),
        );
      } else {
        setSellerResults([]);
      }
    } catch {
      setSellerResults([]);
    } finally {
      setSellerSearching(false);
    }
  }

  async function saveProduct() {
    const ok = await post(
      "/api/admin/shop",
      {
        action: "saveProduct",
        id: productForm.id || undefined,
        name: productForm.name,
        brand: productForm.brand,
        category: productForm.category,
        summary: productForm.summary,
        description: productForm.description,
        priceText: productForm.priceText,
        imageUrl: productForm.imageUrl,
        emoji: productForm.emoji,
        purchaseUrl: productForm.purchaseUrl,
        purchaseLabel: productForm.purchaseLabel,
        isPartner: productForm.isPartner,
        isFeatured: productForm.isFeatured,
        isHidden: productForm.isHidden,
        couponRate: productForm.couponRate === "" ? null : Number(productForm.couponRate),
        couponCondition: productForm.couponCondition || null,
        couponCode: productForm.couponCode,
        sortOrder: productForm.sortOrder === "" ? 100 : Number(productForm.sortOrder),
      },
      productForm.id ? "상품을 수정했습니다." : "새 상품을 추가했습니다.",
    );
    if (ok) setProductForm(EMPTY_PRODUCT);
  }

  const season = data?.season ?? null;
  const records = data?.records ?? [];
  const products = data?.products ?? [];
  const crews = data?.crews ?? [];
  const inquiries = data?.inquiries ?? [];
  const sellers = data?.sellers ?? [];
  const inquiryStatusLabel: Record<string, string> = { received: "접수", reviewing: "검토중", done: "완료" };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setMessage(null);
          setOpen(true);
          setPanelKey((k) => k + 1);
          void loadQuickCounts();
          void load();
        }}
        aria-label="운영자 사이드바 열기"
        aria-haspopup="dialog"
        title="운영자 사이드바"
        data-testid="admin-sidebar-toggle"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-100 bg-white text-slate-600 transition-colors hover:bg-sky-50 hover:text-blue-700"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path d="M9 4v16" />
        </svg>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex"
            role="dialog"
            aria-modal="true"
            aria-label="운영자 사이드바"
            data-testid="admin-sidebar"
          >
            <div
              className="absolute inset-0 bg-slate-900/35 backdrop-blur-[2px]"
              onClick={() => setOpen(false)}
              data-testid="admin-sidebar-backdrop"
            />
            <aside className="relative z-10 flex h-full w-[min(94vw,430px)] flex-col bg-white shadow-[0_0_60px_rgba(15,23,42,0.28)]">
              {/* 헤더 */}
              <div className="flex items-center justify-between gap-2 border-b border-sky-100 px-4 py-3.5">
                <div>
                  <div className="text-[10px] font-extrabold tracking-widest text-blue-600">PLATFORM ADMIN</div>
                  <h2 className="text-[17px] font-extrabold text-slate-900">운영자 콘솔</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="사이드바 닫기"
                  data-testid="admin-sidebar-close"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-100 text-slate-500 hover:bg-sky-50 hover:text-blue-700"
                >
                  ✕
                </button>
              </div>

              {/* 탭 — 1줄: 가입 승인 · 총회원(1탭 접근) / 2줄: 대항전 · 공식랭킹 · 스토어 · 제휴 문의 · 바로가기 */}
              <div
                role="tablist"
                aria-label="운영자 콘솔 탭"
                className="space-y-1.5 border-b border-sky-100 bg-sky-50/60 px-3 py-2"
              >
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "pending"}
                    data-testid="sidebar-tab-pending"
                    onClick={() => selectTab("pending")}
                    className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-[12.5px] font-extrabold transition-colors ${
                      tab === "pending"
                        ? "border-blue-600 bg-blue-600 text-white shadow-[0_8px_18px_-12px_rgba(37,99,235,0.9)]"
                        : "border-sky-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700"
                    }`}
                  >
                    <span aria-hidden="true">✓</span>
                    가입 승인
                    {pendingCount !== null && pendingCount > 0 ? (
                      <span
                        data-testid="sidebar-tab-pending-badge"
                        className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10.5px] leading-4 font-extrabold tabular-nums ${
                          tab === "pending" ? "bg-white text-blue-700" : "bg-blue-600 text-white"
                        }`}
                      >
                        {pendingCount}
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "members"}
                    data-testid="sidebar-tab-members"
                    onClick={() => selectTab("members")}
                    className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border text-[12.5px] font-extrabold transition-colors ${
                      tab === "members"
                        ? "border-blue-600 bg-blue-600 text-white shadow-[0_8px_18px_-12px_rgba(37,99,235,0.9)]"
                        : "border-sky-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      data-testid="sidebar-tab-members-icon"
                      className={tab === "members" ? "brightness-0 invert" : undefined}
                    >
                      👥
                    </span>
                    총회원
                    {totalMembers !== null ? (
                      <span
                        data-testid="sidebar-tab-members-badge"
                        className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10.5px] leading-4 font-extrabold tabular-nums ${
                          tab === "members" ? "bg-white text-blue-700" : "bg-sky-100 text-slate-600"
                        }`}
                      >
                        {totalMembers}
                      </span>
                    ) : null}
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      { id: "battle", label: "대항전", testId: "sidebar-tab-battle" },
                      { id: "records", label: "공식랭킹", testId: "sidebar-tab-records" },
                      { id: "shop", label: "스토어", testId: "sidebar-tab-shop" },
                      { id: "inquiries", label: "제휴 문의", testId: "sidebar-tab-inquiries" },
                      { id: "links", label: "바로가기", testId: "sidebar-tab-links" },
                    ] as { id: SidebarTab; label: string; testId: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={tab === t.id}
                      data-testid={t.testId}
                      onClick={() => selectTab(t.id)}
                      className={`rounded-lg px-1 py-2 text-[11.5px] font-extrabold transition-colors ${
                        tab === t.id ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-white"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {message && (
                <div
                  data-testid="sidebar-message"
                  className={`mx-3 mt-3 rounded-lg border px-3 py-2 text-[12px] font-semibold ${
                    message.type === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-red-200 bg-red-50 text-red-600"
                  }`}
                >
                  {message.text}
                </div>
              )}

              {tab === "pending" || tab === "members" ? (
                /* ── 가입 승인 · 총회원 — 관리자 빠른 메뉴 패널을 드로어 안에 그대로 임베드 ── */
                <div
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#f2f7ff] px-3.5 py-4"
                  data-testid="sidebar-quick-scroll"
                >
                  <AdminQuickAccessPanel
                    key={panelKey}
                    mode="embedded"
                    tab={tab}
                    totalMembers={totalMembers}
                    onTabChange={(next) => setTab(next)}
                    onClose={() => setOpen(false)}
                    onSummary={handleQuickSummary}
                    onChanged={() => {
                      void loadQuickCounts();
                      void load();
                    }}
                  />
                </div>
              ) : (
              <div className="flex-1 space-y-4 overflow-y-auto px-3.5 py-4">
                {loading && !data ? (
                  <p className="py-10 text-center text-[13px] text-slate-500">불러오는 중…</p>
                ) : null}

                {/* ── 0. 플랫폼 설정: 베타 모드(새 크루 개설 즉시 승인) ON/OFF ── */}
                {data ? (
                  <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3" data-testid="sidebar-beta-mode">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[12px] font-extrabold text-slate-900">🧪 베타 모드</div>
                        <div className="text-[10.5px] leading-relaxed text-slate-500">
                          새 크루 10명 대기 없이 즉시 개설·승인
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={data.betaInstantCrewApproval}
                        aria-label="베타 모드 전환"
                        data-testid="sidebar-beta-toggle"
                        disabled={busy !== null}
                        onClick={() =>
                          void post(
                            "/api/admin/settings",
                            { action: "setBetaMode", enabled: !data.betaInstantCrewApproval },
                            !data.betaInstantCrewApproval
                              ? "베타 모드를 ON으로 바꿨습니다. 새 크루는 개설 즉시 정식 승인됩니다."
                              : "베타 모드를 OFF로 바꿨습니다. 새 크루는 10명이 모일 때까지 개설 승인 대기합니다.",
                          )
                        }
                        className={`inline-flex h-7 w-14 shrink-0 items-center rounded-full px-1 text-[11px] font-extrabold transition-colors ${
                          data.betaInstantCrewApproval ? "bg-emerald-500 text-white" : "bg-slate-300 text-slate-700"
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                            data.betaInstantCrewApproval ? "translate-x-7" : "translate-x-0"
                          }`}
                        />
                        <span className="sr-only">{data.betaInstantCrewApproval ? "ON" : "OFF"}</span>
                      </button>
                    </div>
                    <div
                      data-testid="sidebar-beta-state"
                      className={`mt-2 rounded-lg px-2 py-1.5 text-[10.5px] font-bold ${
                        data.betaInstantCrewApproval
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {data.betaInstantCrewApproval
                        ? "ON · 베타 테스트 — 크루 개설 즉시 정식 승인 (코드 가입만 크루장·운영진 승인)"
                        : "OFF · 정식 모드 — 새 크루는 10명 모일 때까지 개설 승인 대기"}
                    </div>
                  </div>
                ) : null}

                {/* ── 1. 대항전 관리 ─────────────────────────────── */}
                {tab === "battle" && data && (
                  <>
                    {/* 있던 대항전(종료 시즌 포함) 목록 — 시즌마다 수정 · 삭제 */}
                    <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-2.5" data-testid="sidebar-season-list">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-extrabold text-slate-700">🏆 대항전 시즌 목록 · 수정/삭제</span>
                        <span className="text-[10.5px] font-semibold text-slate-400">
                          {(data.seasons ?? []).length}개
                        </span>
                      </div>
                      {(data.seasons ?? []).length === 0 ? (
                        <p className="mt-1.5 text-[11px] text-slate-500">등록된 시즌이 없습니다.</p>
                      ) : (
                        <ul className="mt-2 space-y-1.5">
                          {(data.seasons ?? []).map((s) => (
                            <li
                              key={s.id}
                              data-testid={`sidebar-season-row-${s.id}`}
                              className="rounded-lg border border-sky-100 bg-white px-2.5 py-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="truncate text-[12px] font-extrabold text-slate-900">{s.name}</div>
                                  <div className="mt-0.5 text-[10.5px] text-slate-500">
                                    {fmtDate(s.startsAt ?? `${s.startDate}T00:00:00+09:00`)} ~{" "}
                                    {fmtDate(s.endsAt ?? `${s.endDate}T23:59:59+09:00`)} ·{" "}
                                    <span
                                      className={
                                        s.phase === "active"
                                          ? "font-bold text-emerald-700"
                                          : s.phase === "scheduled"
                                            ? "font-bold text-amber-600"
                                            : "font-bold text-slate-600"
                                      }
                                    >
                                      {PHASE_LABEL[s.phase ?? ""] ?? s.status}
                                    </span>
                                    {s.isCurrent ? " · 현재" : ""}
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    data-testid={`sidebar-season-edit-${s.id}`}
                                    disabled={busy !== null}
                                    onClick={() => {
                                      setModalError(null);
                                      setEditSeason({
                                        id: s.id,
                                        name: s.name,
                                        startsAt: s.startsAt,
                                        endsAt: s.endsAt,
                                        startDate: s.startDate,
                                        endDate: s.endDate,
                                        status: s.status,
                                        phase: s.phase,
                                      });
                                    }}
                                    className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-extrabold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
                                  >
                                    수정
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`sidebar-season-delete-${s.id}`}
                                    disabled={busy !== null}
                                    onClick={() => {
                                      setModalError(null);
                                      setConfirmSeason(s);
                                    }}
                                    className="rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                                  >
                                    삭제
                                  </button>
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {!season ? (
                      <div className="rounded-xl border border-dashed border-sky-200 bg-sky-50/50 p-4 text-center text-[12.5px] text-slate-600">
                        진행 중이거나 최근 시즌이 없습니다.
                        <Link href="/admin" onClick={() => setOpen(false)} className="mt-2 block font-bold text-blue-600 underline">
                          /admin 에서 시즌 만들기 →
                        </Link>
                      </div>
                    ) : (
                      <>
                        <div>
                          <div className="text-[12px] font-extrabold text-slate-900">🏆 {season.name}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {PHASE_LABEL[season.phase ?? ""] ?? "시즌"} · 참전·0km 크루 숨김 / 순위 조정은 총 누적 거리 랭킹에 바로 반영됩니다.
                          </div>
                        </div>

                        <ul className="space-y-2">
                          {crews.map((c) => (
                            <li
                              key={c.id}
                              data-testid={`sidebar-crew-row-${c.id}`}
                              className={`rounded-xl border p-2.5 ${
                                c.hidden ? "border-slate-200 bg-slate-50 opacity-70" : "border-sky-100 bg-white"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} />
                                    <Link
                                      href={`/crew?crewId=${encodeURIComponent(c.id)}`}
                                      onClick={() => setOpen(false)}
                                      data-testid={`sidebar-crew-open-${c.id}`}
                                      title={`${c.name} 크루 정보·수정 바로가기`}
                                      className="min-w-0 truncate text-[13px] font-extrabold text-slate-900 underline-offset-2 hover:text-blue-700 hover:underline"
                                    >
                                      {c.name}
                                    </Link>
                                    {c.pending ? (
                                      <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                                        승인 대기
                                      </span>
                                    ) : c.joined ? (
                                      <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-600">
                                        {c.baseRank ? `${c.baseRank}위` : "참전"}
                                      </span>
                                    ) : (
                                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                                        미참전
                                      </span>
                                    )}
                                    {c.hidden && (
                                      <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-600">
                                        숨김
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-1 text-[11px] text-slate-500">
                                    {c.totalKm}km · {c.memberCount}명{c.rankOverride ? ` · 고정 ${c.rankOverride}위` : ""}
                                  </div>
                                  <Link
                                    href={`/crew?crewId=${encodeURIComponent(c.id)}`}
                                    onClick={() => setOpen(false)}
                                    data-testid={`sidebar-crew-edit-${c.id}`}
                                    className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-extrabold text-blue-700 transition-colors hover:bg-blue-100"
                                  >
                                    크루 정보·수정 →
                                  </Link>
                                </div>
                                <div className="flex shrink-0 flex-col gap-1">
                                  {!c.pending ? (
                                    <button
                                      type="button"
                                      disabled={busy !== null}
                                      data-testid={`sidebar-hide-${c.id}`}
                                      onClick={() =>
                                        void post(
                                          "/api/admin/battle",
                                          { action: "hide", seasonId: season.id, crewId: c.id, hidden: !c.hidden },
                                          c.hidden ? `${c.name} 크루를 순위에 복구했습니다.` : `${c.name} 크루를 순위에서 숨겼습니다.`,
                                        )
                                      }
                                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                                        c.hidden
                                          ? "bg-blue-600 text-white hover:bg-blue-700"
                                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                                      }`}
                                    >
                                      {c.hidden ? "복구" : "숨김"}
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    disabled={busy !== null}
                                    data-testid={`sidebar-crew-delete-${c.id}`}
                                    onClick={() => {
                                      setModalError(null);
                                      setConfirmCrew(c);
                                    }}
                                    className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-50"
                                  >
                                    삭제
                                  </button>
                                </div>
                              </div>
                              {!c.pending && (
                              <div className="mt-2 flex items-center gap-1.5">
                                <label className="text-[11px] font-semibold text-slate-500">순위 조정</label>
                                <input
                                  type="number"
                                  min={1}
                                  max={50}
                                  inputMode="numeric"
                                  value={rankInputs[c.id] ?? ""}
                                  onChange={(e) => setRankInputs((cur) => ({ ...cur, [c.id]: e.target.value }))}
                                  placeholder={`자동(${c.baseRank ?? "-"})`}
                                  data-testid={`sidebar-rank-input-${c.id}`}
                                  className="w-24 rounded-lg border border-sky-100 bg-white px-2 py-1 text-[12px] text-slate-800 outline-none focus:border-blue-400"
                                />
                                <button
                                  type="button"
                                  disabled={busy !== null}
                                  data-testid={`sidebar-rank-apply-${c.id}`}
                                  onClick={() =>
                                    void post(
                                      "/api/admin/battle",
                                      {
                                        action: "rank",
                                        seasonId: season.id,
                                        crewId: c.id,
                                        rankOverride: rankInputs[c.id]?.trim() ? Number(rankInputs[c.id]) : null,
                                      },
                                      rankInputs[c.id]?.trim()
                                        ? `${c.name} 크루 순위를 ${rankInputs[c.id]}위로 조정했습니다.`
                                        : `${c.name} 크루 순위를 자동으로 되돌렸습니다.`,
                                    )
                                  }
                                  className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-700"
                                >
                                  적용
                                </button>
                                {c.rankOverride ? (
                                  <button
                                    type="button"
                                    disabled={busy !== null}
                                    data-testid={`sidebar-rank-auto-${c.id}`}
                                    onClick={() =>
                                      void post(
                                        "/api/admin/battle",
                                        { action: "rank", seasonId: season.id, crewId: c.id, rankOverride: null },
                                        `${c.name} 크루 순위를 자동으로 되돌렸습니다.`,
                                      )
                                    }
                                    className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-500 hover:bg-slate-50"
                                  >
                                    자동
                                  </button>
                                ) : null}
                              </div>
                              )}
                            </li>
                          ))}
                        </ul>

                        {/* 경품 배너 */}
                        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                          <div className="text-[12px] font-extrabold text-amber-700">🎁 시즌 경품·보상 배너</div>
                          <p className="mt-0.5 text-[11px] text-slate-500">저장하면 대항전 /board 상단에 자동으로 표시됩니다.</p>
                          <div className="mt-2 space-y-1.5">
                            <input
                              value={prizeBadge}
                              onChange={(e) => setPrizeBadge(e.target.value)}
                              placeholder="배지 문구 (예: 🏆 시즌 경품)"
                              data-testid="sidebar-prize-badge"
                              className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-[12px] outline-none focus:border-amber-400"
                            />
                            <input
                              value={prizeTitle}
                              onChange={(e) => setPrizeTitle(e.target.value)}
                              placeholder="제목 (예: 우승 크루 20% 할인 쿠폰 + 러닝 기어)"
                              data-testid="sidebar-prize-title"
                              className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-[12px] outline-none focus:border-amber-400"
                            />
                            <textarea
                              value={prizeBody}
                              onChange={(e) => setPrizeBody(e.target.value)}
                              rows={3}
                              placeholder="보상 안내 문구를 입력하세요."
                              data-testid="sidebar-prize-body"
                              className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-[12px] outline-none focus:border-amber-400"
                            />
                            <button
                              type="button"
                              disabled={busy !== null}
                              data-testid="sidebar-prize-save"
                              onClick={() =>
                                void post(
                                  "/api/admin/battle",
                                  { action: "prize", seasonId: season.id, badge: prizeBadge, title: prizeTitle, body: prizeBody },
                                  "경품 배너를 저장했습니다.",
                                )
                              }
                              className="w-full rounded-lg bg-amber-500 px-3 py-2 text-[12px] font-extrabold text-white hover:bg-amber-600"
                            >
                              경품 배너 저장
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}

                {/* ── 2. 공식기록 랭킹 관리 ───────────────────────── */}
                {tab === "records" && data && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[12px] font-extrabold text-slate-900">
                        🎽 공식기록 ({records.filter((r) => r.status === "active").length}건 인증 · 삭제{" "}
                        {records.filter((r) => r.status === "deleted").length}건)
                      </div>
                      <Link
                        href="/ranking"
                        onClick={() => setOpen(false)}
                        className="shrink-0 text-[11px] font-bold text-blue-600 underline"
                      >
                        랭킹 페이지 →
                      </Link>
                    </div>
                    {records.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-sky-200 bg-sky-50/50 p-5 text-center text-[12px] text-slate-500">
                        등록된 공식기록이 없습니다.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {records.map((r) => (
                          <li
                            key={r.id}
                            data-testid={`sidebar-record-${r.id}`}
                            className={`rounded-xl border p-2.5 ${
                              r.status === "deleted" ? "border-red-100 bg-red-50/40" : "border-sky-100 bg-white"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                                  <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-extrabold text-blue-700">
                                    {r.distanceLabel || officialDistanceLabel(r.distance)}
                                  </span>
                                  <span className="font-extrabold text-slate-900">{r.timeLabel}</span>
                                  <span className={`font-bold ${r.status === "deleted" ? "text-slate-400 line-through" : "text-slate-700"}`}>
                                    {r.memberName}
                                  </span>
                                  <span className="text-[10.5px] text-slate-500">{r.crewName}</span>
                                  <span className="text-[10.5px] text-slate-400">· {r.ageGroup}</span>
                                </div>
                                <div className="mt-0.5 truncate text-[11px] text-slate-500">
                                  {r.raceName} · 등록 {fmtDate(r.createdAt)}
                                </div>
                                {r.proofUrl || r.proofImageUrl ? (
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    {r.proofUrl ? (
                                      <a
                                        href={r.proofUrl}
                                        target="_blank"
                                        rel="noopener noreferrer nofollow"
                                        data-testid={`sidebar-proof-url-${r.id}`}
                                        className="text-[10.5px] font-bold text-blue-600 underline"
                                      >
                                        🔗 기록 확인
                                      </a>
                                    ) : null}
                                    {r.proofImageUrl ? (
                                      <ProofImageLink
                                        url={r.proofImageUrl}
                                        testId={`sidebar-proof-image-${r.id}`}
                                        label="🖼️ 기록증"
                                      />
                                    ) : null}
                                  </div>
                                ) : null}
                                {r.status === "deleted" && (
                                  <div className="mt-1 text-[11px] font-semibold text-red-600">
                                    삭제됨 · 사유: {r.deleteReason || "-"}
                                  </div>
                                )}
                              </div>
                              {r.status === "active" ? (
                                <button
                                  type="button"
                                  data-testid={`sidebar-record-delete-${r.id}`}
                                  onClick={() => {
                                    setDeleteTarget(r.id);
                                    setDeleteReason("");
                                  }}
                                  className="shrink-0 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50"
                                >
                                  삭제
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy !== null}
                                  data-testid={`sidebar-record-restore-${r.id}`}
                                  onClick={() =>
                                    void post(
                                      "/api/admin/official-records",
                                      { action: "restore", id: r.id },
                                      `${r.memberName} 님의 기록을 복구했습니다.`,
                                    )
                                  }
                                  className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                                >
                                  복구
                                </button>
                              )}
                            </div>
                            {deleteTarget === r.id && r.status === "active" && (
                              <div className="mt-2 flex items-center gap-1.5">
                                <input
                                  value={deleteReason}
                                  onChange={(e) => setDeleteReason(e.target.value)}
                                  placeholder="삭제 사유 (필수, 예: 허위 기록)"
                                  data-testid={`sidebar-record-reason-${r.id}`}
                                  className="min-w-0 flex-1 rounded-lg border border-red-200 bg-white px-2 py-1 text-[12px] outline-none focus:border-red-400"
                                />
                                <button
                                  type="button"
                                  disabled={busy !== null}
                                  data-testid={`sidebar-record-confirm-${r.id}`}
                                  onClick={async () => {
                                    const ok = await post(
                                      "/api/admin/official-records",
                                      { action: "delete", id: r.id, reason: deleteReason },
                                      `${r.memberName} 님의 기록을 삭제했습니다.`,
                                    );
                                    if (ok) {
                                      setDeleteTarget(null);
                                      setDeleteReason("");
                                    }
                                  }}
                                  className="shrink-0 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700"
                                >
                                  삭제 확정
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(null)}
                                  className="shrink-0 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-500"
                                >
                                  취소
                                </button>
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}

                {/* ── 3. 스토어 관리 ─────────────────────────────── */}
                {tab === "shop" && data && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[12px] font-extrabold text-slate-900">🛍️ 스토어 상품 ({products.length}개)</div>
                      <Link href="/shop" onClick={() => setOpen(false)} className="shrink-0 text-[11px] font-bold text-blue-600 underline">
                        스토어 페이지 →
                      </Link>
                    </div>

                    {/* ── 판매자(셀러) 관리 (060) — 지정/해제 · 상점명·상태 ── */}
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3" data-testid="sidebar-sellers">
                      <div className="text-[12px] font-extrabold text-emerald-800">🏪 판매자 ({sellers.length}명)</div>
                      <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">
                        판매자로 지정된 회원은 스토어에 상품을 올리고 판매자 센터(/seller)를 쓸 수 있어요. 판매 정지하면
                        상품이 스토어에서 숨겨집니다.
                      </p>
                      {sellers.length > 0 ? (
                        <ul className="mt-2 space-y-2">
                          {sellers.map((s) => {
                            const edit = sellerEdits[s.id] ?? { storeName: s.storeName, status: s.status };
                            return (
                              <li key={s.id} data-testid={`sidebar-seller-row-${s.id}`} className="rounded-xl border border-emerald-100 bg-white p-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="truncate text-[12px] font-extrabold text-slate-900">{s.memberName}</div>
                                    <div className="truncate text-[10.5px] text-slate-500">{s.memberEmail || s.memberPhone || s.memberId}</div>
                                  </div>
                                  <span
                                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold ${
                                      edit.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                                    }`}
                                  >
                                    {edit.status === "active" ? "판매 중" : "판매 정지"}
                                  </span>
                                </div>
                                <div className="mt-1.5 grid grid-cols-[1fr_92px] gap-1.5">
                                  <input
                                    value={edit.storeName}
                                    onChange={(e) =>
                                      setSellerEdits((prev) => ({ ...prev, [s.id]: { ...edit, storeName: e.target.value } }))
                                    }
                                    placeholder="상점명"
                                    data-testid={`sidebar-seller-store-${s.id}`}
                                    className="rounded-lg border border-emerald-100 px-2 py-1 text-[12px] outline-none focus:border-emerald-400"
                                  />
                                  <select
                                    value={edit.status}
                                    onChange={(e) =>
                                      setSellerEdits((prev) => ({ ...prev, [s.id]: { ...edit, status: e.target.value } }))
                                    }
                                    data-testid={`sidebar-seller-status-${s.id}`}
                                    className="rounded-lg border border-emerald-100 bg-white px-2 py-1 text-[11.5px] font-bold text-slate-700"
                                  >
                                    <option value="active">판매 중</option>
                                    <option value="suspended">판매 정지</option>
                                  </select>
                                </div>
                                <div className="mt-1.5 flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy !== null}
                                    data-testid={`sidebar-seller-save-${s.id}`}
                                    onClick={() =>
                                      void post(
                                        "/api/admin/sellers",
                                        {
                                          action: "update",
                                          sellerId: s.id,
                                          storeName: edit.storeName,
                                          status: edit.status,
                                        },
                                        `‘${edit.storeName}’ 판매자 정보를 저장했습니다.`,
                                      )
                                    }
                                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
                                  >
                                    저장
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy !== null}
                                    data-testid={`sidebar-seller-remove-${s.id}`}
                                    onClick={() => {
                                      if (window.confirm(`‘${s.storeName}’ 판매자 지정을 해제할까요? 상품은 전부 숨김 처리됩니다.`)) {
                                        void post(
                                          "/api/admin/sellers",
                                          { action: "remove", sellerId: s.id },
                                          `‘${s.storeName}’ 판매자 지정을 해제했습니다.`,
                                        );
                                      }
                                    }}
                                    className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                                  >
                                    해제
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="mt-2 rounded-lg bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-500">
                          아직 지정된 판매자가 없습니다.
                        </p>
                      )}

                      {/* 회원 검색 → 판매자 지정 */}
                      <div className="mt-2 rounded-xl border border-dashed border-emerald-200 bg-white p-2.5">
                        <div className="text-[11px] font-extrabold text-slate-700">➕ 회원을 판매자로 지정</div>
                        <div className="mt-1.5 flex gap-1.5">
                          <input
                            value={sellerQuery}
                            onChange={(e) => setSellerQuery(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void searchSellerCandidates();
                              }
                            }}
                            placeholder="이름 · 아이디 · 전화번호 검색"
                            data-testid="sidebar-seller-search-input"
                            className="rounded-lg border border-emerald-100 px-2 py-1.5 text-[12px] outline-none focus:border-emerald-400"
                          />
                          <button
                            type="button"
                            disabled={sellerSearching}
                            onClick={() => void searchSellerCandidates()}
                            data-testid="sidebar-seller-search-btn"
                            className="shrink-0 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                          >
                            {sellerSearching ? "검색 중…" : "검색"}
                          </button>
                        </div>
                        {sellerResults !== null ? (
                          sellerResults.length === 0 ? (
                            <p className="mt-1.5 text-[11px] text-slate-500">검색 결과가 없습니다.</p>
                          ) : (
                            <ul className="mt-1.5 space-y-1">
                              {sellerResults.map((m) => (
                                <li key={m.id} className="flex items-center justify-between gap-2 rounded-lg bg-sky-50/70 px-2 py-1.5">
                                  <div className="min-w-0">
                                    <div className="truncate text-[11.5px] font-extrabold text-slate-800">{m.name}</div>
                                    <div className="truncate text-[10px] text-slate-500">
                                      {[m.username ? `@${m.username}` : "", m.email || m.phone].filter(Boolean).join(" · ")}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={busy !== null}
                                    data-testid={`sidebar-seller-assign-${m.id}`}
                                    onClick={() =>
                                      void post(
                                        "/api/admin/sellers",
                                        { action: "assign", memberId: m.id },
                                        `${m.name} 님을 판매자로 지정했습니다.`,
                                      )
                                    }
                                    className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
                                  >
                                    지정
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )
                        ) : null}
                      </div>
                    </div>

                    {/* ── 공식 무통장 입금 계좌 (판매자 계좌가 없는 주문에 안내) ── */}
                    <div className="rounded-xl border border-sky-100 bg-white p-3" data-testid="sidebar-official-bank">
                      <div className="text-[12px] font-extrabold text-slate-900">🏦 공식 무통장 입금 계좌</div>
                      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                        <input
                          value={bankForm.bankName}
                          onChange={(e) => setBankForm((f) => ({ ...f, bankName: e.target.value }))}
                          placeholder="은행"
                          data-testid="sidebar-bank-name"
                          className="rounded-lg border border-sky-100 px-2 py-1 text-[12px] outline-none focus:border-blue-400"
                        />
                        <input
                          value={bankForm.bankAccount}
                          onChange={(e) => setBankForm((f) => ({ ...f, bankAccount: e.target.value }))}
                          placeholder="계좌번호"
                          data-testid="sidebar-bank-account"
                          className="rounded-lg border border-sky-100 px-2 py-1 text-[12px] tabular-nums outline-none focus:border-blue-400"
                        />
                        <input
                          value={bankForm.bankHolder}
                          onChange={(e) => setBankForm((f) => ({ ...f, bankHolder: e.target.value }))}
                          placeholder="예금주"
                          data-testid="sidebar-bank-holder"
                          className="rounded-lg border border-sky-100 px-2 py-1 text-[12px] outline-none focus:border-blue-400"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busy !== null}
                        data-testid="sidebar-bank-save"
                        onClick={() =>
                          void post(
                            "/api/admin/shop",
                            { action: "savePaymentSettings", ...bankForm },
                            "공식 무통장 입금 계좌를 저장했습니다.",
                          )
                        }
                        className="mt-2 w-full rounded-lg bg-blue-600 px-3 py-1.5 text-[12px] font-extrabold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        계좌 저장
                      </button>
                    </div>

                    {/* 쿠폰 발급 조건 */}
                    <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
                      <div className="text-[12px] font-extrabold text-blue-700">🎟️ 우수 크루 할인 쿠폰 조건</div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <label className="text-[10.5px] font-bold text-slate-500">
                          대항전 상위 크루 수 (20%)
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={couponForm.topCrewCount}
                            onChange={(e) => setCouponForm((f) => ({ ...f, topCrewCount: e.target.value }))}
                            data-testid="sidebar-coupon-topcount"
                            className="mt-0.5 w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-[12px] text-slate-800"
                          />
                        </label>
                        <label className="text-[10.5px] font-bold text-slate-500">
                          20% 쿠폰 코드
                          <input
                            value={couponForm.topCrewCode}
                            onChange={(e) => setCouponForm((f) => ({ ...f, topCrewCode: e.target.value.toUpperCase() }))}
                            data-testid="sidebar-coupon-topcode"
                            className="mt-0.5 w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-[12px] font-mono text-slate-800"
                          />
                        </label>
                        <label className="text-[10.5px] font-bold text-slate-500">
                          활동 기준 거리 (km)
                          <input
                            type="number"
                            min={0}
                            max={1000}
                            value={couponForm.activeKm}
                            onChange={(e) => setCouponForm((f) => ({ ...f, activeKm: e.target.value }))}
                            data-testid="sidebar-coupon-activekm"
                            className="mt-0.5 w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-[12px] text-slate-800"
                          />
                        </label>
                        <label className="text-[10.5px] font-bold text-slate-500">
                          최근 기준 일수
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={couponForm.activeDays}
                            onChange={(e) => setCouponForm((f) => ({ ...f, activeDays: e.target.value }))}
                            data-testid="sidebar-coupon-activedays"
                            className="mt-0.5 w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-[12px] text-slate-800"
                          />
                        </label>
                        <label className="col-span-2 text-[10.5px] font-bold text-slate-500">
                          활동 우수 10% 쿠폰 코드
                          <input
                            value={couponForm.activeCode}
                            onChange={(e) => setCouponForm((f) => ({ ...f, activeCode: e.target.value.toUpperCase() }))}
                            data-testid="sidebar-coupon-activecode"
                            className="mt-0.5 w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-[12px] font-mono text-slate-800"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        disabled={busy !== null}
                        data-testid="sidebar-coupon-save"
                        onClick={() =>
                          void post(
                            "/api/admin/shop",
                            {
                              action: "saveCouponRules",
                              topCrewCount: Number(couponForm.topCrewCount),
                              topCrewCode: couponForm.topCrewCode,
                              activeKm: Number(couponForm.activeKm),
                              activeDays: Number(couponForm.activeDays),
                              activeCode: couponForm.activeCode,
                            },
                            "쿠폰 발급 조건을 저장했습니다.",
                          )
                        }
                        className="mt-2 w-full rounded-lg bg-blue-600 px-3 py-1.5 text-[12px] font-extrabold text-white hover:bg-blue-700"
                      >
                        쿠폰 규칙 저장
                      </button>
                    </div>

                    {/* 상품 폼 */}
                    <div className="rounded-xl border border-sky-100 bg-white p-3">
                      <div className="flex items-center justify-between">
                        <div className="text-[12px] font-extrabold text-slate-900">
                          {productForm.id ? "✏️ 상품 수정" : "➕ 새 상품 추가"}
                        </div>
                        {productForm.id ? (
                          <button
                            type="button"
                            onClick={() => setProductForm(EMPTY_PRODUCT)}
                            data-testid="sidebar-product-new"
                            className="text-[11px] font-bold text-blue-600 underline"
                          >
                            새 상품으로 전환
                          </button>
                        ) : null}
                      </div>
                      <div className="mt-2 space-y-1.5">
                        <input
                          value={productForm.name}
                          onChange={(e) => setProductForm((f) => ({ ...f, name: e.target.value }))}
                          placeholder="상품명 *"
                          data-testid="sidebar-product-name"
                          className="w-full rounded-lg border border-sky-100 px-2.5 py-1.5 text-[12px] outline-none focus:border-blue-400"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={productForm.category}
                            onChange={(e) => setProductForm((f) => ({ ...f, category: e.target.value }))}
                            data-testid="sidebar-product-category"
                            className="w-full rounded-lg border border-sky-100 bg-white px-2 py-1.5 text-[12px]"
                          >
                            {SHOP_CATEGORIES.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <input
                            value={productForm.brand}
                            onChange={(e) => setProductForm((f) => ({ ...f, brand: e.target.value }))}
                            placeholder="브랜드/셀렉트명"
                            data-testid="sidebar-product-brand"
                            className="w-full rounded-lg border border-sky-100 px-2.5 py-1.5 text-[12px] outline-none focus:border-blue-400"
                          />
                        </div>
                        <input
                          value={productForm.summary}
                          onChange={(e) => setProductForm((f) => ({ ...f, summary: e.target.value }))}
                          placeholder="한 줄 요약"
                          data-testid="sidebar-product-summary"
                          className="w-full rounded-lg border border-sky-100 px-2.5 py-1.5 text-[12px] outline-none focus:border-blue-400"
                        />
                        <textarea
                          value={productForm.description}
                          onChange={(e) => setProductForm((f) => ({ ...f, description: e.target.value }))}
                          rows={2}
                          placeholder="설명"
                          data-testid="sidebar-product-description"
                          className="w-full rounded-lg border border-sky-100 px-2.5 py-1.5 text-[12px] outline-none focus:border-blue-400"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            value={productForm.priceText}
                            onChange={(e) => setProductForm((f) => ({ ...f, priceText: e.target.value }))}
                            placeholder="가격 표시 (예: 18,000원)"
                            data-testid="sidebar-product-price"
                            className="w-full rounded-lg border border-sky-100 px-2.5 py-1.5 text-[12px] outline-none focus:border-blue-400"
                          />
                          <input
                            value={productForm.emoji}
                            onChange={(e) => setProductForm((f) => ({ ...f, emoji: e.target.value }))}
                            placeholder="대표 이모지"
                            data-testid="sidebar-product-emoji"
                            className="w-full rounded-lg border border-sky-100 px-2.5 py-1.5 text-[12px] outline-none focus:border-blue-400"
                          />
                        </div>
                        <input
                          value={productForm.imageUrl}
                          onChange={(e) => setProductForm((f) => ({ ...f, imageUrl: e.target.value }))}
                          placeholder="이미지 URL (선택)"
                          data-testid="sidebar-product-image"
                          className="w-full rounded-lg border border-sky-100 px-2.5 py-1.5 text-[12px] outline-none focus:border-blue-400"
                        />
                        <input
                          value={productForm.purchaseUrl}
                          onChange={(e) => setProductForm((f) => ({ ...f, purchaseUrl: e.target.value }))}
                          placeholder="구매·제휴 URL (쿠팡 파트너스 등)"
                          data-testid="sidebar-product-purchaseUrl"
                          className="w-full rounded-lg border border-sky-100 px-2.5 py-1.5 text-[12px] outline-none focus:border-blue-400"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            value={productForm.purchaseLabel}
                            onChange={(e) => setProductForm((f) => ({ ...f, purchaseLabel: e.target.value }))}
                            placeholder="버튼 문구 (구매하기)"
                            data-testid="sidebar-product-purchaseLabel"
                            className="w-full rounded-lg border border-sky-100 px-2.5 py-1.5 text-[12px] outline-none focus:border-blue-400"
                          />
                          <input
                            type="number"
                            value={productForm.sortOrder}
                            onChange={(e) => setProductForm((f) => ({ ...f, sortOrder: e.target.value }))}
                            placeholder="정렬 순서"
                            data-testid="sidebar-product-sort"
                            className="w-full rounded-lg border border-sky-100 px-2.5 py-1.5 text-[12px] outline-none focus:border-blue-400"
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <select
                            value={productForm.couponRate}
                            onChange={(e) => setProductForm((f) => ({ ...f, couponRate: e.target.value }))}
                            data-testid="sidebar-product-rate"
                            className="w-full rounded-lg border border-sky-100 bg-white px-2 py-1.5 text-[12px]"
                          >
                            <option value="">쿠폰 없음</option>
                            <option value="10">10% 쿠폰</option>
                            <option value="20">20% 쿠폰</option>
                          </select>
                          <select
                            value={productForm.couponCondition}
                            onChange={(e) => setProductForm((f) => ({ ...f, couponCondition: e.target.value }))}
                            data-testid="sidebar-product-condition"
                            className="w-full rounded-lg border border-sky-100 bg-white px-2 py-1.5 text-[12px]"
                          >
                            <option value="">발급 대상</option>
                            {COUPON_CONDITIONS.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          <input
                            value={productForm.couponCode}
                            onChange={(e) => setProductForm((f) => ({ ...f, couponCode: e.target.value.toUpperCase() }))}
                            placeholder="전용 코드(선택)"
                            data-testid="sidebar-product-code"
                            className="w-full rounded-lg border border-sky-100 px-2 py-1.5 font-mono text-[12px] outline-none focus:border-blue-400"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11.5px] font-semibold text-slate-600">
                          <label className="inline-flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={productForm.isPartner}
                              onChange={(e) => setProductForm((f) => ({ ...f, isPartner: e.target.checked }))}
                              data-testid="sidebar-product-partner"
                            />
                            크루원 제휴 특전 상품
                          </label>
                          <label className="inline-flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={productForm.isFeatured}
                              onChange={(e) => setProductForm((f) => ({ ...f, isFeatured: e.target.checked }))}
                            />
                            추천 강조
                          </label>
                          <label className="inline-flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={productForm.isHidden}
                              onChange={(e) => setProductForm((f) => ({ ...f, isHidden: e.target.checked }))}
                              data-testid="sidebar-product-hidden"
                            />
                            비노출
                          </label>
                        </div>
                        <button
                          type="button"
                          disabled={busy !== null}
                          data-testid="sidebar-product-save"
                          onClick={() => void saveProduct()}
                          className="w-full rounded-lg bg-slate-900 px-3 py-2 text-[12px] font-extrabold text-white hover:bg-slate-700"
                        >
                          {productForm.id ? "상품 수정 저장" : "상품 추가 저장"}
                        </button>
                      </div>
                    </div>

                    {/* 상품 목록 */}
                    <ul className="space-y-2">
                      {products.map((p) => (
                        <li
                          key={p.id}
                          data-testid={`sidebar-product-row-${p.id}`}
                          className={`rounded-xl border p-2.5 ${
                            p.is_hidden ? "border-slate-200 bg-slate-50 opacity-75" : "border-sky-100 bg-white"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[14px]">{p.emoji || "🛍️"}</span>
                                <span className="truncate text-[12.5px] font-extrabold text-slate-900">{p.name}</span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-bold">
                                <span className="rounded-full bg-sky-50 px-1.5 py-0.5 text-slate-600">
                                  {shopCategoryLabel(p.category)}
                                </span>
                                {p.seller_id ? (
                                  <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-emerald-700">판매자 상품</span>
                                ) : null}
                                {p.is_partner && (
                                  <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-blue-700">제휴 특전</span>
                                )}
                                {p.coupon_rate && p.coupon_condition ? (
                                  <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                                    {p.coupon_rate}% · {couponConditionLabel(p.coupon_condition)}
                                  </span>
                                ) : null}
                                {p.is_hidden && (
                                  <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-slate-600">비노출</span>
                                )}
                              </div>
                              <div className="mt-1 text-[10.5px] text-slate-500">
                                순서 {p.sort_order} · {p.price_text || "가격 미표시"}
                              </div>
                            </div>
                            <div className="flex shrink-0 flex-col gap-1">
                              <button
                                type="button"
                                onClick={() => editProduct(p)}
                                data-testid={`sidebar-product-edit-${p.id}`}
                                className="rounded-lg border border-sky-200 bg-white px-2 py-1 text-[10.5px] font-bold text-blue-700 hover:bg-sky-50"
                              >
                                수정
                              </button>
                              <button
                                type="button"
                                disabled={busy !== null}
                                data-testid={`sidebar-product-toggle-${p.id}`}
                                onClick={() =>
                                  void post(
                                    "/api/admin/shop",
                                    { action: "toggleProduct", id: p.id, hidden: !p.is_hidden },
                                    p.is_hidden ? `“${p.name}” 상품을 다시 노출했습니다.` : `“${p.name}” 상품을 비노출했습니다.`,
                                  )
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-bold text-slate-600 hover:bg-slate-50"
                              >
                                {p.is_hidden ? "노출" : "비노출"}
                              </button>
                              <button
                                type="button"
                                disabled={busy !== null}
                                data-testid={`sidebar-product-delete-${p.id}`}
                                onClick={() => {
                                  if (window.confirm(`“${p.name}” 상품을 삭제할까요?`)) {
                                    void post(
                                      "/api/admin/shop",
                                      { action: "deleteProduct", id: p.id },
                                      `“${p.name}” 상품을 삭제했습니다.`,
                                    );
                                  }
                                }}
                                className="rounded-lg border border-red-200 bg-white px-2 py-1 text-[10.5px] font-bold text-red-600 hover:bg-red-50"
                              >
                                삭제
                              </button>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                )}

                {/* ── 3-2. 제휴 문의 ─────────────────────────────── */}
                {tab === "inquiries" && data && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[12px] font-extrabold text-slate-900">
                        🤝 입점·제휴 문의 ({inquiries.length}건)
                      </div>
                      <span className="text-[10.5px] font-bold text-slate-500">
                        접수 {inquiries.filter((i) => i.status === "received").length} · 완료{" "}
                        {inquiries.filter((i) => i.status === "done").length}
                      </span>
                    </div>
                    {inquiries.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-sky-100 bg-sky-50/40 px-3 py-8 text-center text-[12px] text-slate-500">
                        아직 접수된 제휴 문의가 없습니다. /shop 상단 [🤝 입점·제휴 문의]로 들어온 문의가 여기에
                        표시됩니다.
                      </p>
                    ) : (
                      <ul className="space-y-2" data-testid="sidebar-inquiry-list">
                        {inquiries.map((q) => (
                          <li
                            key={q.id}
                            data-testid={`sidebar-inquiry-${q.id}`}
                            data-status={q.status}
                            className="rounded-xl border border-sky-100 bg-white p-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[13px] font-extrabold text-slate-900">{q.companyName}</span>
                                  <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-extrabold text-blue-700">
                                    {q.inquiryType}
                                  </span>
                                  <span
                                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                                      q.status === "done"
                                        ? "bg-emerald-50 text-emerald-700"
                                        : q.status === "reviewing"
                                          ? "bg-amber-50 text-amber-700"
                                          : "bg-rose-50 text-rose-600"
                                    }`}
                                  >
                                    {inquiryStatusLabel[q.status] ?? q.status}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] font-bold text-slate-600">
                                  {q.contactName} · {q.contactInfo}
                                </div>
                                <div className="mt-0.5 text-[10.5px] text-slate-400">
                                  {new Intl.DateTimeFormat("ko-KR", {
                                    timeZone: "Asia/Seoul",
                                    year: "2-digit",
                                    month: "2-digit",
                                    day: "2-digit",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  }).format(new Date(q.createdAt))}
                                </div>
                              </div>
                            </div>
                            <p className="mt-2 whitespace-pre-wrap rounded-lg bg-sky-50/60 px-2.5 py-2 text-[11.5px] leading-relaxed text-slate-700">
                              {q.message}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              {(["received", "reviewing", "done"] as const).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  data-testid={`sidebar-inquiry-status-${q.id}-${st}`}
                                  disabled={busy !== null || q.status === st}
                                  onClick={() =>
                                    void post(
                                      "/api/admin/inquiries",
                                      { id: q.id, status: st },
                                      `문의 상태를 [${inquiryStatusLabel[st]}](으)로 바꿨습니다.`,
                                    )
                                  }
                                  aria-pressed={q.status === st}
                                  className={`rounded-lg border px-2 py-1 text-[10.5px] font-extrabold transition-colors disabled:opacity-50 ${
                                    q.status === st
                                      ? "border-blue-400 bg-blue-600 text-white"
                                      : "border-sky-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
                                  }`}
                                >
                                  {inquiryStatusLabel[st]}
                                </button>
                              ))}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}

                {/* ── 4. 바로가기 ───────────────────────────────── */}
                {tab === "links" && (
                  <div className="space-y-2">
                    {[
                      { href: "/admin#all-crews", label: "🏠 전체 크루 통합 관리", desc: "크루 승인·구독·크루장 지정" },
                      { href: "/admin#all-members", label: "👥 전체 회원 통합 조회", desc: "회원 정보·연락처·PB 검색" },
                      { href: "/lounge?tab=feed&category=notice", label: "📢 광장 공지 모아보기", desc: "플랫폼 공지 게시판" },
                      { href: "/lounge/new?category=notice", label: "✏️ 광장 공지 작성", desc: "플랫폼 총관리자 공지 올리기" },
                      { href: "/ranking", label: "🎽 공식기록 개인 랭킹", desc: "연령대·종목별 공식 기록 순위" },
                      { href: "/shop", label: "🛍️ 상점", desc: "제휴 상품 · 쿠폰 특전" },
                      { href: "/board", label: "🏆 크루대항전 보드", desc: "시즌 랭킹과 경품 배너" },
                      { href: "/admin", label: "⚙️ 플랫폼 관리 · 시즌 설정", desc: "시즌 생성·시작·종료, 요금제" },
                    ].map((l) => (
                      <Link
                        key={l.href}
                        href={l.href}
                        onClick={() => setOpen(false)}
                        data-testid={`sidebar-link-${l.href.split("?")[0].replace(/[^a-z]/g, "")}`}
                        className="block rounded-xl border border-sky-100 bg-white px-3 py-2.5 transition-colors hover:bg-sky-50"
                      >
                        <div className="text-[13px] font-extrabold text-slate-900">{l.label}</div>
                        <div className="text-[11px] text-slate-500">{l.desc}</div>
                      </Link>
                    ))}
                    <p className="pt-2 text-center text-[10.5px] text-slate-400">
                      운영자 사이드바는 플랫폼 총관리자에게만 표시됩니다.
                    </p>
                  </div>
                )}
              </div>
              )}
            </aside>
          </div>,
          document.body,
        )}

      <ConfirmDeleteModal
        open={!!confirmCrew}
        onClose={() => {
          if (busy !== null) return;
          setConfirmCrew(null);
          setModalError(null);
        }}
        title="크루 삭제"
        targetLabel="삭제할 크루"
        targetName={confirmCrew?.name ?? ""}
        warning={
          <>
            · 승인 대기 신청 크루든 개설된 크루든 삭제됩니다.
            <br />
            · 소속 크루원은 삭제되지 않고 무소속 회원으로 전환됩니다.
            <br />
            · 크루 게시글·댓글·팀·기록·가민 연동 등이 함께 삭제되며 되돌릴 수 없습니다.
          </>
        }
        busy={busy === `delete-${confirmCrew?.id}`}
        error={modalError}
        testIdPrefix="confirm-delete-crew"
        onConfirm={() => void confirmDeleteCrew()}
      />

      <ConfirmDeleteModal
        open={!!confirmSeason}
        onClose={() => {
          if (busy !== null) return;
          setConfirmSeason(null);
          setModalError(null);
        }}
        title="대항전 시즌 삭제"
        targetLabel="삭제할 대항전 시즌"
        targetName={confirmSeason?.name ?? ""}
        warning={
          <>
            · 시즌과 참전 기록·순위 조정·경품 배너가 함께 삭제되며 되돌릴 수 없습니다.
            <br />
            · 크루별 마일리지 기록 자체는 지워지지 않습니다.
          </>
        }
        busy={busy === `season-delete-${confirmSeason?.id}`}
        error={modalError}
        testIdPrefix="confirm-delete-season"
        onConfirm={() => void confirmDeleteSeason()}
      />

      <SeasonEditModal
        season={editSeason}
        onClose={() => setEditSeason(null)}
        onSaved={(next) => {
          setEditSeason(null);
          setMessage({ type: "ok", text: `[${next.name}] 시즌을 수정했습니다.` });
          void load();
          router.refresh();
        }}
      />
    </>
  );
}
