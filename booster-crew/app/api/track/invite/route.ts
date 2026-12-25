import { NextResponse } from "next/server";

import { jsonError, readJsonBody } from "@/lib/api";
import {
  INVITE_EVENT_TYPE,
  INVITE_HIT_COOKIE,
  INVITE_HIT_MAX_AGE,
  cookieValueFromHeader,
  isBotUserAgent,
  normalizeInvitePath,
  sanitizeInviteSlug,
} from "@/lib/invite-links";
import { INVITE_EVENTS_TABLE } from "@/lib/invite-links-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getDb, isDbConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

/** 기록하지 않고 200 으로 조용히 끝낸다 — 방문자 화면에는 아무 영향이 없다 */
function notRecorded(reason: string) {
  return NextResponse.json({ ok: true, recorded: false, reason }, { headers: NO_STORE });
}

/**
 * 초대 링크(?from=<slug>) 방문 기록 — InviteTracker(클라이언트)가 세션당 1회만 보낸다.
 *  · 레이트 리밋(분당 30회/IP) · 봇/크롤러 UA 제외 · 교차 출처 요청 무시 · 같은 방문자 30분 중복 방지.
 *  · DB 가 실패해도 200 { ok:true, recorded:false } 로 조용히 끝난다(화면 렌더링·가입 흐름 비차단).
 */
export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, "invite:track");
  if (limited) return limited;

  const body = await readJsonBody(request);
  const slug = sanitizeInviteSlug(body.slug);
  if (!slug) return jsonError("초대 링크 슬러그가 올바르지 않습니다.");

  // 같은 출처(우리 화면)에서 보낸 fetch 만 기록 — 이 헤더가 없는 서버 간 호출은 UA 로 한 번 더 거른다
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return notRecorded("cross-site");

  // 크롤러·미리보기 봇·스크립트는 세지 않는다 (카카오톡·네이버 인앱 브라우저의 실제 방문은 기록)
  if (isBotUserAgent(request.headers.get("user-agent"))) return notRecorded("bot");

  // 같은 방문자가 30분 안에 같은 링크를 다시 연 것은 중복으로 본다
  const hit = cookieValueFromHeader(request.headers.get("cookie"), INVITE_HIT_COOKIE);
  if (hit && sanitizeInviteSlug(hit) === slug) return notRecorded("duplicate");

  if (!isDbConfigured()) return notRecorded("no-db");

  try {
    const { error } = await getDb()
      .from(INVITE_EVENTS_TABLE)
      .insert({
        slug,
        event_type: INVITE_EVENT_TYPE.visit,
        member_id: null,
        path: normalizeInvitePath(body.path),
      });
    if (error) return notRecorded("db-error");
  } catch {
    return notRecorded("db-error");
  }

  const response = NextResponse.json({ ok: true, recorded: true }, { headers: NO_STORE });
  response.cookies.set(INVITE_HIT_COOKIE, slug, {
    maxAge: INVITE_HIT_MAX_AGE,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
