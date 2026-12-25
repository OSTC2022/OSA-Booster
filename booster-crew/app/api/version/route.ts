import { NextResponse } from "next/server";

import { APP_VERSION } from "@/lib/app-version";

export const dynamic = "force-dynamic";

/**
 * 경량 버전 확인 API — GET /api/version
 *  · { ok: true, version: "<배포 커밋 SHA 또는 배포 ID>" }
 *  · 어떤 캐시에도 남지 않도록 no-store (CDN·브라우저 모두)
 *  · 클라이언트(components/version-updater.tsx)가 백그라운드에서 돌아올 때마다 호출해
 *    새 배포가 있으면 자동 새로고침하거나 상단 배너로 안내한다
 */
export async function GET() {
  const response = NextResponse.json({ ok: true, version: APP_VERSION }, { status: 200 });
  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  response.headers.set("CDN-Cache-Control", "no-store");
  response.headers.set("Vercel-CDN-Cache-Control", "no-store");
  response.headers.set("Pragma", "no-cache");
  return response;
}
