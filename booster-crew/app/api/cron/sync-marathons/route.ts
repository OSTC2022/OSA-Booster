import { NextResponse } from "next/server";

import { getSession, isPlatformAdmin } from "@/lib/auth";
import { syncMarathonEvents } from "@/lib/marathon-sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function hasCronSecret(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

async function isAuthorized(request: Request): Promise<boolean> {
  if (hasCronSecret(request)) return true;
  if (request.headers.get("x-vercel-cron")) return true;
  const session = await getSession();
  return Boolean(session && isPlatformAdmin(session.member));
}

/** 전국 공용 마라톤 대회 자동 동기화 (Vercel Cron · 플랫폼 관리자 호출) */
export async function GET(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const result = await syncMarathonEvents();
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}

export async function POST(request: Request) {
  return GET(request);
}
