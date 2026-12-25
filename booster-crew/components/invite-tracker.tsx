"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import {
  INVITE_COOKIE,
  INVITE_COOKIE_MAX_AGE,
  INVITE_STORAGE_KEY,
  INVITE_TRACKED_KEY,
  sanitizeInviteSlug,
} from "@/lib/invite-links";

function readCookie(name: string): string | null {
  const prefix = `${name}=`;
  for (const part of document.cookie.split(";")) {
    const item = part.trim();
    if (!item.startsWith(prefix)) continue;
    const raw = item.slice(prefix.length);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

function writeCookie(name: string, value: string, maxAge: number): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=/; SameSite=Lax${secure}`;
}

/**
 * 초대 링크(?from=<slug>) 첫 유입을 쿠키·localStorage 에 저장하고 방문을 1회 기록하는 클라이언트 추적기.
 *  · proxy.ts 가 첫 페이지 요청에서 쿠키를 이미 저장하지만, 클라이언트 이동(Link)으로 ?from= 에 들어온
 *    경우와 localStorage 저장을 여기서 보완한다. (First-touch — 기존 값이 있으면 덮어쓰지 않음)
 *  · 화면에는 아무것도 그리지 않고, fetch 실패도 조용히 무시한다 — 렌더링을 절대 막지 않는다.
 */
export function InviteTracker() {
  const pathname = usePathname();

  useEffect(() => {
    try {
      const cookieSlug = sanitizeInviteSlug(readCookie(INVITE_COOKIE));
      const storedSlug = sanitizeInviteSlug(window.localStorage.getItem(INVITE_STORAGE_KEY));

      // 쿠키가 있으면 localStorage 를 쿠키 값으로 맞추고, localStorage 에만 남아 있으면 쿠키를 복구한다
      if (cookieSlug && storedSlug !== cookieSlug) {
        window.localStorage.setItem(INVITE_STORAGE_KEY, cookieSlug);
      } else if (!cookieSlug && storedSlug) {
        writeCookie(INVITE_COOKIE, storedSlug, INVITE_COOKIE_MAX_AGE);
      }

      const slug = sanitizeInviteSlug(new URLSearchParams(window.location.search).get("from"));
      if (!slug) return;

      // First-touch — 쿠키·localStorage 어느 쪽에도 기존 값이 없을 때만 새로 저장
      if (!cookieSlug && !storedSlug) {
        writeCookie(INVITE_COOKIE, slug, INVITE_COOKIE_MAX_AGE);
        window.localStorage.setItem(INVITE_STORAGE_KEY, slug);
      }

      // 방문 기록 — 같은 브라우저 세션(탭)에서 같은 링크는 1회만 보낸다
      const trackedKey = `${INVITE_TRACKED_KEY}:${slug}`;
      if (window.sessionStorage.getItem(trackedKey)) return;
      window.sessionStorage.setItem(trackedKey, "1");
      void fetch("/api/track/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, path: window.location.pathname }),
        cache: "no-store",
        keepalive: true,
      }).catch(() => {
        /* 네트워크 실패는 조용히 무시 — 화면에는 영향 없음 */
      });
    } catch {
      /* 저장소·URL 접근 불가 시 무시 — 화면 렌더링에 영향 없음 */
    }
  }, [pathname]);

  return null;
}
