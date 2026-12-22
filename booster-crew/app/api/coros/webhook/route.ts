import { NextResponse } from "next/server";

import {
  applyCorosSportDataList,
  getCorosConfig,
  verifyCorosWebhookHeaders,
  type CorosWebhookPayload,
} from "@/lib/coros";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * 코로스 웹훅 — COROS Open API Workout Summary Data Push (공식 문서 §5.3).
 *  · GET  : Service Status Check API — HTTP 200 이면 정상 (파트너 신청 폼의 SERVICE STATUS CHECK URL)
 *  · POST : 헤더 `client` · `secret` 검증(문서 §5.3.2) →
 *           본문 { sportDataList: [...] } 의 각 워크아웃을 대항전 대표 크루 1곳의 crew_mileage_logs 에
 *           러닝(mode/subMode 러닝 계열)만 자동 적재 (source='coros', external_id=labelId)
 *  · 응답   : { "message": "ok", "result": "0000" } — 0000 이 아니면 COROS 가 재전송(최대 2회, 중복 가능 → 멱등).
 */
export async function GET() {
  const cfg = getCorosConfig();
  return NextResponse.json({
    ok: true,
    service: "coros-webhook",
    endpoint: "/api/coros/webhook",
    webhookConfigured: cfg.webhookConfigured,
    oauthConfigured: cfg.configured,
    time: new Date().toISOString(),
  });
}

function corosReply(message: string, result: string, status: number) {
  return NextResponse.json({ message, result }, { status });
}

export async function POST(request: Request) {
  const cfg = getCorosConfig();
  const rawBody = await request.text();
  const client = (request.headers.get("client") ?? "").trim();
  const secret = (request.headers.get("secret") ?? "").trim();

  // 헤더가 없으면 설정 여부와 무관하게 인증 실패
  if (!client || !secret) {
    return corosReply("authentication failed", "1001", 401);
  }
  if (!cfg.configured || !cfg.webhookConfigured) {
    return corosReply("webhook secret not configured", "1002", 503);
  }
  if (!verifyCorosWebhookHeaders(request.headers, cfg)) {
    return corosReply("authentication failed", "1001", 401);
  }

  let payload: CorosWebhookPayload;
  try {
    const parsed = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object") throw new Error("not an object");
    payload = parsed as CorosWebhookPayload;
  } catch {
    return corosReply("invalid json", "1003", 400);
  }

  // 일일 데이터 푸시 등 sportDataList 가 없는 본문은 받기만 하고 성공 응답(다른 종류 데이터는 이 엔드포인트에서 처리하지 않음)
  if (!Array.isArray(payload.sportDataList)) {
    return NextResponse.json({ message: "ok", result: "0000", ignored: true });
  }

  try {
    const outcome = await applyCorosSportDataList(payload);
    console.info("[coros] webhook sportDataList", {
      received: outcome.received,
      results: outcome.results.map((r) => ({
        openId: r.openId ? `${r.openId.slice(0, 6)}…` : "",
        labelId: r.labelId,
        known: r.known,
        applied: r.applied,
        creditedKm: r.creditedKm,
        skipped: r.skipped,
      })),
    });
    return NextResponse.json({ message: "ok", result: "0000" });
  } catch (error) {
    console.error("[coros] webhook processing failed", error instanceof Error ? error.message : error);
    return corosReply("processing failed", "9999", 500);
  }
}
