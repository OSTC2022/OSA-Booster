"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { MemberAvatar } from "@/components/member-avatar";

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

/**
 * 헤더 인앱 알림 종(🔔) + 미읽음 빨간 점 → 드롭다운 알림함.
 *  · 목록은 열 때 /api/notifications 에서 최신 20개를 읽는다.
 *  · 항목을 누르면 읽음 처리 후 해당 글로 이동, [전체 읽음] 지원.
 *  · 60초마다(화면이 보일 때) 미읽음 개수를 가볍게 동기화한다.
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

  useEffect(() => {
    if (!open) return;
    void load();
  }, [open, load]);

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
