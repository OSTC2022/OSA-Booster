"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { APP_VERSION } from "@/lib/app-version";

/** 같은 이벤트 폭주(visibilitychange + focus + pageshow 동시 발생) 시 버전 확인을 한 번만 */
const CHECK_MIN_INTERVAL_MS = 10_000;
/** 보고 있는 동안에도 가끔 확인 — 입력을 마치고 돌아왔을 때 자동 새로고침 기회 */
const CHECK_INTERVAL_MS = 5 * 60_000;
/** 방금 새 버전으로 새로고침했는데도 같은 버전이 또 보이면 무한 새로고침을 막는다 */
const RELOAD_GUARD_KEY = "crewone.versionReload";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (target as HTMLInputElement).type.toLowerCase();
    return !["button", "submit", "reset", "checkbox", "radio", "hidden", "file", "range", "color", "image"].includes(type);
  }
  return target.isContentEditable;
}

/**
 * 지금 화면에 "입력 중인 폼·열린 모달"이 있는지.
 *  · 이 페이지에서 입력한 적이 있거나, 입력칸에 포커스가 있거나, 내용이 들어 있거나, 모달이 열려 있으면
 *    자동 새로고침 대신 상단 배너로만 안내해 사용자가 적던 내용을 잃지 않게 한다
 */
function hasUnsavedWork(typedInPage: boolean): boolean {
  if (typedInPage) return true;
  if (isEditableTarget(document.activeElement)) return true;
  if (document.querySelector('[role="dialog"], [aria-modal="true"], dialog[open]')) return true;
  const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    "input, textarea, select",
  );
  for (const field of Array.from(fields)) {
    if (field.disabled) continue;
    if ("readOnly" in field && field.readOnly) continue;
    const type = ((field as HTMLInputElement).type ?? "").toLowerCase();
    if (["hidden", "checkbox", "radio", "button", "submit", "reset", "file", "range", "color"].includes(type)) continue;
    if (typeof field.value === "string" && field.value.trim().length > 0) return true;
  }
  return false;
}

/** 새 버전으로 새로고침 — 직전에 같은 버전으로 이미 새로고침했으면 false (루프 방지) */
function reloadForVersion(version: string): boolean {
  try {
    const raw = window.sessionStorage.getItem(RELOAD_GUARD_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { version?: string; at?: number };
      if (parsed.version === version && Date.now() - (parsed.at ?? 0) < 60_000) return false;
    }
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, JSON.stringify({ version, at: Date.now() }));
  } catch {
    /* sessionStorage 사용 불가 시 그대로 진행 */
  }
  window.location.reload();
  return true;
}

/**
 * PWA(홈 화면 앱)·백그라운드 탭 새 버전 자동 반영
 *  · 아이폰 홈 화면 앱은 백그라운드에서 다시 열면 이전 JS 를 메모리에서 그대로 복원해 새 배포가 바로 안 보인다
 *  · visibilitychange · pageshow · focus 로 돌아올 때마다 GET /api/version(no-store) 을 확인해
 *    서버 버전(APP_VERSION)이 바뀌었으면
 *      ① 입력 중인 폼·모달이 없을 때 → window.location.reload() 로 바로 최신 버전
 *      ② 입력 중·모달이 열려 있으면 → 상단 "새 버전이 있어요 · 새로고침" 배너로 안전하게 안내
 */
export function VersionUpdater() {
  const pathname = usePathname();
  const [staleVersion, setStaleVersion] = useState<string | null>(null);
  const lastCheckRef = useRef(0);
  const checkingRef = useRef(false);
  const reloadingRef = useRef(false);
  const staleRef = useRef<string | null>(null);
  const typedRef = useRef(false);

  // 다른 화면으로 이동하면 "입력 흔적" 초기화
  useEffect(() => {
    typedRef.current = false;
  }, [pathname]);

  const check = useCallback(async (opts: { force?: boolean } = {}) => {
    if (reloadingRef.current || checkingRef.current) return;
    const now = Date.now();
    if (!opts.force && now - lastCheckRef.current < CHECK_MIN_INTERVAL_MS) return;
    lastCheckRef.current = now;
    checkingRef.current = true;
    try {
      const res = await fetch(`/api/version?t=${now}`, {
        cache: "no-store",
        credentials: "same-origin",
        headers: { "Cache-Control": "no-cache" },
      });
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as { ok?: boolean; version?: string } | null;
      const serverVersion = typeof data?.version === "string" ? data.version.trim() : "";
      if (!serverVersion || serverVersion === APP_VERSION) {
        staleRef.current = null;
        setStaleVersion(null);
        return;
      }
      staleRef.current = serverVersion;
      if (document.visibilityState === "visible" && !hasUnsavedWork(typedRef.current)) {
        reloadingRef.current = true;
        if (reloadForVersion(serverVersion)) return;
      }
      setStaleVersion(serverVersion);
    } catch {
      /* 오프라인·네트워크 오류 — 다음 기회에 다시 확인 */
    } finally {
      checkingRef.current = false;
    }
  }, []);

  useEffect(() => {
    // ① 사용자가 이 화면에서 입력을 시작하면 자동 새로고침을 멈추고 배너로만 안내
    const onInput = (event: Event) => {
      if (isEditableTarget(event.target)) typedRef.current = true;
    };
    document.addEventListener("input", onInput, true);

    // ② 백그라운드에서 돌아오는 모든 순간에 버전 확인
    const onVisibility = () => {
      if (document.visibilityState === "visible") void check();
    };
    const onFocus = () => void check();
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void check({ force: true });
      else void check();
    };
    const onOnline = () => void check();

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("online", onOnline);

    // 첫 진입(이미 구버전 HTML 이 열려 있을 때) + 보고 있는 동안 주기 확인
    const boot = window.setTimeout(() => void check({ force: true }), 50);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, CHECK_INTERVAL_MS);

    return () => {
      document.removeEventListener("input", onInput, true);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("online", onOnline);
      window.clearTimeout(boot);
      window.clearInterval(timer);
    };
  }, [check]);

  function handleManualReload() {
    reloadingRef.current = true;
    try {
      window.sessionStorage.removeItem(RELOAD_GUARD_KEY);
    } catch {
      /* ignore */
    }
    window.location.reload();
  }

  if (!staleVersion) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[90] flex justify-center px-3 pt-[max(0.5rem,env(safe-area-inset-top))]"
      role="status"
      aria-live="polite"
      data-testid="version-update-banner"
    >
      <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-blue-200 bg-white/95 py-1 pr-1 pl-3 text-[12px] font-extrabold text-blue-700 shadow-[0_12px_30px_-12px_rgba(37,99,235,0.55)] backdrop-blur">
        <span aria-hidden="true">✨</span>
        <span className="whitespace-nowrap">새 버전이 있어요</span>
        <button
          type="button"
          onClick={handleManualReload}
          data-testid="version-update-reload"
          className="inline-flex h-7 shrink-0 items-center rounded-full bg-blue-600 px-2.5 text-[11.5px] font-extrabold text-white transition hover:bg-blue-700"
        >
          새로고침
        </button>
        <button
          type="button"
          onClick={() => setStaleVersion(null)}
          aria-label="새 버전 안내 닫기"
          data-testid="version-update-dismiss"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
