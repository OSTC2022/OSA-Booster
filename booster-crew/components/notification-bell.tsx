"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { MemberAvatar } from "@/components/member-avatar";
import { NOTIFICATION_CATEGORIES } from "@/lib/notification-shared";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
  actorName: string | null;
  actorAvatarUrl: string | null;
};

type PushState =
  | "loading"
  | "unsupported"
  | "ios_install"
  | "server_disabled"
  | "denied"
  | "subscribed"
  | "unsubscribed";

const PUSH_STATE_TEXT: Record<PushState, string> = {
  loading: "확인 중…",
  unsupported: "이 브라우저는 휴대폰 알림 미지원",
  ios_install: "홈 화면에 추가 후 켤 수 있어요",
  server_disabled: "알림 서버 준비 중",
  denied: "차단됨 · 브라우저 설정에서 허용 필요",
  subscribed: "구독중 · 이 기기로 알림이 와요",
  unsubscribed: "꺼짐",
};

function relativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const diff = Date.now() - t;
  if (diff < 60_000) return "방금 전";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}분 전`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}시간 전`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)}일 전`;
  const d = new Date(t);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * 알림 링크 정규화 — 가입 신청(join_request) 알림은 DB에 예전 링크(tab=members)가 남아 있어도
 * 클릭 즉시 크루 관리의 `가입 승인` 탭(#approvals)으로 직행하게 맞춰 준다.
 */
function resolveNotificationLink(item: NotificationItem): string | null {
  if (item.type !== "join_request") return item.linkUrl;
  const fallback = "/crew?tab=approvals#approvals";
  if (!item.linkUrl) return fallback;
  try {
    const url = new URL(item.linkUrl, window.location.origin);
    url.searchParams.set("tab", "approvals");
    url.hash = "approvals";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia?.("(display-mode: standalone)").matches) return true;
  } catch {
    /* ignore */
  }
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** VAPID 공개키(base64url) → Uint8Array */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * 헤더 인앱 알림 종(🔔) + 미읽음 빨간 점 → 드롭다운 알림함.
 *  · 목록은 열 때 /api/notifications 에서 최신 20개를 읽는다.
 *  · 항목을 누르면 읽음 처리 후 해당 글로 이동, [전체 읽음] 지원.
 *  · 60초마다(화면이 보일 때) 미읽음 개수를 가볍게 동기화한다.
 *  · 상단 컴팩트 바: [휴대폰 알림 받기] 웹 푸시 토글 + [⚙️ 설정] 종류별 ON/OFF 6종
 */
export function NotificationBell({ initialUnread = 0, testId = "notification-bell" }: { initialUnread?: number; testId?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  // 웹 푸시(휴대폰 알림) 상태
  const [pushState, setPushState] = useState<PushState>("loading");
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNotice, setPushNotice] = useState<string | null>(null);

  // 종류별 ON/OFF 설정
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [prefsBusy, setPrefsBusy] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const c of NOTIFICATION_CATEGORIES) initial[c.id] = true;
    return initial;
  });

  useEffect(() => {
    setUnread(initialUnread);
  }, [initialUnread]);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "알림을 불러오지 못했습니다.");
      }
      setItems(Array.isArray(data.items) ? (data.items as NotificationItem[]) : []);
      setUnread(Number(data.unreadCount ?? 0));
      setError(null);
    } catch (err) {
      if (!silent) setError(err instanceof Error ? err.message : "알림을 불러오지 못했습니다.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadPrefs = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications/preferences", { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; preferences?: Record<string, boolean>; error?: string };
      if (!res.ok || data.ok !== true || !data.preferences) {
        throw new Error(data.error || "알림 설정을 불러오지 못했습니다.");
      }
      setPrefs({ ...data.preferences });
      setPrefsLoaded(true);
      setPrefsError(null);
    } catch (err) {
      setPrefsError(err instanceof Error ? err.message : "알림 설정을 불러오지 못했습니다.");
    }
  }, []);

  /** 웹 푸시 지원·권한·서버키·구독 상태 판별 (패널을 열 때만 호출) */
  const refreshPushState = useCallback(async () => {
    if (!isPushSupported()) {
      setPushState("unsupported");
      return;
    }
    if (isIosDevice() && !isStandaloneMode()) {
      setPushState("ios_install");
      return;
    }
    if (Notification.permission === "denied") {
      setPushState("denied");
      return;
    }
    try {
      const res = await fetch("/api/notifications/push/key", { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; configured?: boolean; publicKey?: string | null };
      if (!res.ok || data.ok !== true || !data.configured || !data.publicKey) {
        setPushState("server_disabled");
        return;
      }
    } catch {
      setPushState("server_disabled");
      return;
    }
    try {
      // 이미 권한이 granted 일 때만 서비스워커를 등록한다 (초기 로드 성능 · 불필요한 팝업 방지)
      let reg = await navigator.serviceWorker.getRegistration("/");
      if (!reg && Notification.permission === "granted") {
        reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      }
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      setPushState(sub && Notification.permission === "granted" ? "subscribed" : "unsubscribed");
    } catch {
      setPushState("unsubscribed");
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void load();
    void loadPrefs();
    void refreshPushState();
  }, [open, load, loadPrefs, refreshPushState]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 60_000);
    const onFocus = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function openItem(item: NotificationItem) {
    if (busy) return;
    if (!item.isRead) {
      setBusy(item.id);
      // 낙관적 읽음 처리
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
      setUnread((n) => Math.max(0, n - 1));
      try {
        await fetch("/api/notifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id }),
        });
      } catch {
        // 읽음 처리 실패는 이동을 막지 않는다
      } finally {
        setBusy(null);
      }
    }
    const link = resolveNotificationLink(item);
    if (link) {
      setOpen(false);
      router.push(link);
    }
  }

  async function markAllRead() {
    if (busy || unread === 0) return;
    setBusy("all");
    const prevItems = items;
    const prevUnread = unread;
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnread(0);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      if (!res.ok) throw new Error("fail");
    } catch {
      setItems(prevItems);
      setUnread(prevUnread);
    } finally {
      setBusy(null);
    }
  }

  async function enablePush() {
    if (pushBusy) return;
    setPushBusy(true);
    setPushNotice(null);
    try {
      if (!isPushSupported()) {
        setPushState("unsupported");
        return;
      }
      if (isIosDevice() && !isStandaloneMode()) {
        setPushState("ios_install");
        return;
      }
      if (Notification.permission === "denied") {
        setPushState("denied");
        return;
      }
      const keyRes = await fetch("/api/notifications/push/key", { cache: "no-store" });
      const keyData = (await keyRes.json().catch(() => ({}))) as { ok?: boolean; configured?: boolean; publicKey?: string | null };
      const publicKey = keyData.publicKey ?? null;
      if (!keyRes.ok || keyData.ok !== true || !keyData.configured || !publicKey) {
        setPushState("server_disabled");
        return;
      }
      let permission: NotificationPermission = Notification.permission;
      if (permission !== "granted") permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPushState(permission === "denied" ? "denied" : "unsubscribed");
        setPushNotice("브라우저 알림 권한을 허용해야 휴대폰 알림을 받을 수 있어요.");
        return;
      }
      let reg = await navigator.serviceWorker.getRegistration("/");
      if (!reg) reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
        });
      }
      const json = sub.toJSON();
      const res = await fetch("/api/notifications/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
          userAgent: navigator.userAgent,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || data.ok !== true) throw new Error(data.error || "구독 저장에 실패했습니다.");
      setPushState("subscribed");
      setPushNotice("휴대폰 알림을 켰어요. 새 소식이 오면 이 기기로 알려 드릴게요.");
    } catch {
      setPushNotice("휴대폰 알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.");
      await refreshPushState();
    } finally {
      setPushBusy(false);
    }
  }

  async function disablePush() {
    if (pushBusy) return;
    setPushBusy(true);
    setPushNotice(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        const endpoint = sub.endpoint;
        await fetch("/api/notifications/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint }),
        }).catch(() => undefined);
        await sub.unsubscribe().catch(() => undefined);
      }
      setPushState("unsubscribed");
      setPushNotice("휴대폰 알림을 껐어요.");
    } catch {
      setPushNotice("휴대폰 알림을 끄지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setPushBusy(false);
    }
  }

  async function togglePref(category: string) {
    if (prefsBusy) return;
    const prev = prefs[category] !== false;
    const next = !prev;
    setPrefs((p) => ({ ...p, [category]: next }));
    setPrefsBusy(category);
    setPrefsError(null);
    try {
      const res = await fetch("/api/notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences: { [category]: next } }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; preferences?: Record<string, boolean>; error?: string };
      if (!res.ok || data.ok !== true || !data.preferences) throw new Error(data.error || "저장에 실패했습니다.");
      setPrefs({ ...data.preferences });
    } catch (err) {
      setPrefs((p) => ({ ...p, [category]: prev }));
      setPrefsError(err instanceof Error ? err.message : "알림 설정을 저장하지 못했습니다.");
    } finally {
      setPrefsBusy(null);
    }
  }

  const pushOn = pushState === "subscribed";
  const pushToggleDisabled =
    pushBusy ||
    pushState === "loading" ||
    pushState === "unsupported" ||
    pushState === "ios_install" ||
    pushState === "server_disabled" ||
    pushState === "denied";

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        data-testid={testId}
        aria-label={unread > 0 ? `알림 ${unread}개 읽지 않음` : "알림"}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`relative inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
          open
            ? "border-blue-300 bg-blue-50 text-blue-700"
            : "border-sky-100 bg-white text-slate-600 hover:border-sky-300 hover:bg-sky-50 hover:text-blue-700"
        }`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-[18px] w-[18px]" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13.7 20a2 2 0 0 1-3.4 0" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {unread > 0 ? (
          <span
            data-testid="notification-badge"
            className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold leading-none text-white ring-2 ring-white"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="알림함"
          data-testid="notification-panel"
          className="absolute right-[-2.75rem] top-full z-50 mt-1.5 w-[min(22rem,calc(100vw-1.25rem))] overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-[0_20px_50px_-18px_rgba(37,99,235,0.45)] lg:right-0"
        >
          <div className="flex items-center justify-between gap-2 border-b border-sky-100 bg-sky-50/60 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-slate-900">
              🔔 알림
              {unread > 0 ? (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white">
                  {unread}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              data-testid="notification-mark-all"
              disabled={unread === 0 || busy === "all"}
              onClick={() => void markAllRead()}
              className="rounded-lg px-2 py-1 text-[11px] font-bold text-blue-600 transition-colors hover:bg-blue-50 disabled:opacity-40"
            >
              전체 읽음
            </button>
          </div>

          {/* 상단 컴팩트 바 — 휴대폰 알림 받기(웹 푸시) + ⚙️ 설정(알림 종류별 ON/OFF) */}
          <div className="border-b border-sky-100 bg-white px-3.5 py-2.5" data-testid="notif-push-bar">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[12px] font-extrabold text-slate-800">휴대폰 알림 받기</p>
                <p
                  data-testid="notif-push-state"
                  data-push-state={pushState}
                  className="truncate text-[10.5px] font-semibold text-slate-500"
                >
                  {PUSH_STATE_TEXT[pushState]}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={pushOn}
                  aria-label="휴대폰 알림 받기"
                  data-testid="notif-push-toggle"
                  disabled={pushToggleDisabled && !pushOn}
                  onClick={() => void (pushOn ? disablePush() : enablePush())}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full border transition-colors disabled:opacity-50 ${
                    pushOn ? "border-blue-600 bg-blue-600" : "border-slate-300 bg-slate-200"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      pushOn ? "translate-x-[18px]" : "translate-x-[2px]"
                    }`}
                  />
                </button>
                <button
                  type="button"
                  data-testid="notif-settings-toggle"
                  aria-expanded={prefsOpen}
                  onClick={() => setPrefsOpen((v) => !v)}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-extrabold transition-colors ${
                    prefsOpen
                      ? "border-blue-300 bg-blue-50 text-blue-700"
                      : "border-sky-100 bg-white text-slate-600 hover:border-sky-300"
                  }`}
                >
                  ⚙️ 설정
                </button>
              </div>
            </div>

            {pushState === "ios_install" ? (
              <p
                data-testid="notif-ios-hint"
                className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[10.5px] font-semibold leading-snug text-amber-800"
              >
                아이폰은 사파리 → 홈 화면에 추가 후 켤 수 있어요
              </p>
            ) : null}
            {pushState === "denied" ? (
              <p className="mt-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[10.5px] font-semibold leading-snug text-rose-700">
                브라우저 알림 권한이 차단돼 있어요. 주소창 옆 자물쇠 → 알림 → 허용으로 바꿔 주세요.
              </p>
            ) : null}
            {pushState === "unsupported" ? (
              <p className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10.5px] font-semibold leading-snug text-slate-500">
                이 브라우저는 휴대폰 알림을 지원하지 않아요. 인앱 알림(🔔)은 그대로 받습니다.
              </p>
            ) : null}
            {pushState === "server_disabled" ? (
              <p className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10.5px] font-semibold leading-snug text-slate-500">
                알림 서버 준비 중이에요. 준비되면 인앱 알림(🔔)과 함께 휴대폰으로도 알려 드릴게요.
              </p>
            ) : null}
            {pushNotice ? (
              <p
                data-testid="notif-push-notice"
                className="mt-1.5 rounded-lg bg-blue-50 px-2.5 py-1.5 text-[10.5px] font-semibold leading-snug text-blue-700"
              >
                {pushNotice}
              </p>
            ) : null}

            {prefsOpen ? (
              <div
                className="mt-2.5 space-y-1.5 rounded-xl border border-sky-100 bg-sky-50/60 p-2.5"
                data-testid="notif-prefs-panel"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-extrabold text-slate-700">알림 종류별 설정</p>
                  <span className="text-[10px] font-semibold text-slate-400">끄면 인앱 · 푸시 모두 안 와요</span>
                </div>
                {prefsError ? (
                  <p data-testid="notif-prefs-error" className="text-[10.5px] font-semibold text-rose-600">
                    {prefsError}
                  </p>
                ) : null}
                {!prefsLoaded && !prefsError ? (
                  <p className="py-2 text-center text-[11px] text-slate-400">설정 불러오는 중…</p>
                ) : null}
                {prefsLoaded
                  ? NOTIFICATION_CATEGORIES.map((c) => {
                      const on = prefs[c.id] !== false;
                      return (
                        <div
                          key={c.id}
                          data-testid={`notif-pref-row-${c.id}`}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <p className="text-[11.5px] font-bold leading-tight text-slate-800">{c.label}</p>
                            <p className="mt-0.5 text-[10px] leading-tight text-slate-400">{c.description}</p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={on}
                            aria-label={`${c.label} 알림`}
                            data-testid={`notif-pref-switch-${c.id}`}
                            disabled={prefsBusy === c.id}
                            onClick={() => void togglePref(c.id)}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50 ${
                              on ? "border-blue-600 bg-blue-600" : "border-slate-300 bg-slate-200"
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                                on ? "translate-x-[18px]" : "translate-x-[2px]"
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })
                  : null}
              </div>
            ) : null}
          </div>

          <div className="max-h-[60vh] overflow-y-auto" data-testid="notification-list">
            {loading ? (
              <p className="px-4 py-8 text-center text-[12px] text-slate-500">알림 불러오는 중…</p>
            ) : error ? (
              <p className="px-4 py-6 text-center text-[12px] text-rose-600">{error}</p>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-[13px] font-bold text-slate-700">아직 알림이 없어요.</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
                  마음에 드는 크루원 프로필 카드에서 <b className="text-slate-700">🔔 팔로우</b>를 누르면
                  새 글을 올릴 때 알려 드려요.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-sky-50">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      role="menuitem"
                      data-testid={`notification-item-${n.id}`}
                      data-read={n.isRead ? "true" : "false"}
                      onClick={() => void openItem(n)}
                      className={`flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition-colors hover:bg-sky-50 ${
                        n.isRead ? "bg-white" : "bg-blue-50/50"
                      }`}
                    >
                      {n.actorName ? (
                        <MemberAvatar name={n.actorName} avatarUrl={n.actorAvatarUrl ?? null} size={32} ring={false} />
                      ) : (
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[14px]">
                          🔔
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start gap-1.5">
                          {!n.isRead ? <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" aria-hidden="true" /> : null}
                          <span className={`min-w-0 flex-1 text-[12.5px] leading-snug ${n.isRead ? "font-bold text-slate-700" : "font-extrabold text-slate-900"}`}>
                            {n.title}
                          </span>
                        </span>
                        {n.body ? (
                          <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-relaxed text-slate-500">{n.body}</span>
                        ) : null}
                        <span className="mt-1 block text-[10.5px] font-semibold text-slate-400">{relativeTime(n.createdAt)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
