import { NextResponse } from "next/server";

import {
  applySuuntoWorkoutToCrew,
  getSuuntoConfig,
  verifySuuntoSignature,
  type SuuntoWebhookPayload,
} from "@/lib/suunto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** 순토 웹훅 health — 배포·모니터링 확인용 (GET 200) */
export async function GET() {
  const cfg = getSuuntoConfig();
  return NextResponse.json({
    ok: true,
    service: "suunto-webhook",
    endpoint: "/api/suunto/webhook",
    webhookSecretConfigured: cfg.webhookConfigured,
    oauthConfigured: cfg.configured,
    time: new Date().toISOString(),
  });
}

/**
 * 순토 Cloud API 웹훅 수신 — Suunto Partner Integration.
 *  · X-HMAC-SHA256-Signature: 요청 본문 + SUUNTO_WEBHOOK_SECRET 의 HMAC-SHA256 hex
 *  · 서명 없음 → 401 · 서명 불일치 → 401 · 비밀값 미설정(서명 있음) → 503
 *  · WORKOUT_CREATED → username 으로 연결 회원 조회 → 대항전 대표 크루 1곳의 crew_mileage_logs 에
 *    러닝(activityId 러닝 계열) 자동 적재 (source='suunto', external_id=workoutKey)
 *  · Suunto 는 2초 내 2XX 응답을 요구하므로 항상 가볍게 처리하고, 처리 못 한 이벤트도 200 으로 ack 한다.
 */
export async function POST(request: Request) {
  const cfg = getSuuntoConfig();
  const rawBody = await request.text();
  const signature = request.headers.get("x-hmac-sha256-signature");

  // 서명 헤더가 없으면 비밀값 설정 여부와 무관하게 401
  if (!signature || !signature.trim()) {
    return NextResponse.json({ ok: false, error: "missing_signature" }, { status: 401 });
  }
  if (!cfg.webhookSecret) {
    return NextResponse.json({ ok: false, error: "webhook_secret_not_configured" }, { status: 503 });
  }
  if (!verifySuuntoSignature(rawBody, signature, cfg.webhookSecret)) {
    return NextResponse.json({ ok: false, error: "invalid_signature" }, { status: 401 });
  }

  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("application/x-www-form-urlencoded")) {
    // (레거시) form 기반 알림은 workoutid·username 만 오고 거리 정보가 없다 — 200 OK 로 받아만 둔다
    return NextResponse.json({ ok: true, ignored: true, reason: "legacy_form_format" });
  }

  let payload: SuuntoWebhookPayload;
  try {
    const parsed = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object") throw new Error("not an object");
    payload = parsed as SuuntoWebhookPayload;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const type = String(payload.type ?? "").trim().toUpperCase();
  if (type !== "WORKOUT_CREATED") {
    return NextResponse.json({ ok: true, ignored: true, type: type || "unknown" });
  }

  try {
    const result = await applySuuntoWorkoutToCrew(payload);
    console.info("[suunto] webhook WORKOUT_CREATED", {
      username: typeof payload.username === "string" ? payload.username : null,
      workoutKey: payload.workout?.workoutKey ?? null,
      result,
    });
    return NextResponse.json({ ok: true, type, result });
  } catch (error) {
    console.error("[suunto] webhook processing failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, error: "processing_failed" }, { status: 500 });
  }
}
