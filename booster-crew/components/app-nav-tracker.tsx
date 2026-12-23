"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const NAV_STACK_KEY = "crewone.navStack";

/** 같은 탭(세션) 안에서 거쳐 온 앱 내부 경로 스택 — ← 뒤로가기가 "같은 오리진 히스토리 있음"을 판단할 때 쓴다 */
export function readNavStack(): string[] {
  try {
    const raw = window.sessionStorage.getItem(NAV_STACK_KEY);
    const arr = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** 앱 내부 페이지 이동을 추적해 sessionStorage 스택에 쌓는다 (직접 진입 · 첫 화면은 스택 길이 1) */
export function AppNavTracker() {
  const pathname = usePathname();
  useEffect(() => {
    try {
      const stack = readNavStack();
      if (stack[stack.length - 1] !== pathname) {
        stack.push(pathname);
        window.sessionStorage.setItem(NAV_STACK_KEY, JSON.stringify(stack.slice(-30)));
      }
    } catch {
      /* sessionStorage 사용 불가 시 무시 */
    }
  }, [pathname]);
  return null;
}
