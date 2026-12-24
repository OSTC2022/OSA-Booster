import { jsonError, jsonOk, readJsonBody, str } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { LIVE_CHEER_EMOJIS, cleanCheerText } from "@/lib/live-tracking";
import { normalizeLiveCheerRow, resolveLiveRoom } from "@/lib/live-tracking-data";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ key: string }> };

/**
 * 응원 등록 — 비로그인 방문자도 이름만 입력하면 바로 남길 수 있다.
 * body: { authorName, emoji?(허용 반응), message?(한 줄 응원), runnerId?(특정 러너에게) }
 */
export async function POST(request: Request, { params }: RouteContext) {
  // 공개 쓰기(비로그인 가능) — IP당 30회/분. 방 단위 도배 방지는 아래 DB 검사가 다시 한 번 막는다.
  const limited = await enforceRateLimit(request, "live:cheer");
  if (limited) return limited;
  const { key } = await params;
  const room = await resolveLiveRoom(key);
  if (!room) return jsonError("응원방을 찾을 수 없습니다.", 404);

  const body = await readJsonBody(request);
  const session = await getSession().catch(() => null);

  let authorName = cleanCheerText(body.authorName, 20);
  if (!authorName && session?.member?.name) authorName = cleanCheerText(session.member.name, 20);
  if (!authorName) return jsonError("응원하는 분의 이름을 입력해 주세요.");

  const emojiRaw = str(body.emoji);
  const emoji = emojiRaw ? (LIVE_CHEER_EMOJIS.includes(emojiRaw as (typeof LIVE_CHEER_EMOJIS)[number]) ? emojiRaw : null) : null;
  if (emojiRaw && !emoji) return jsonError("지원하지 않는 응원 반응입니다.");

  const message = cleanCheerText(body.message, 120) || null;
  if (!emoji && !message) return jsonError("응원 반응을 누르거나 한 줄 응원을 입력해 주세요.");

  const db = getDb();
  let runnerId: string | null = null;
  const runnerIdRaw = str(body.runnerId);
  if (runnerIdRaw) {
    const { data: runner } = await db.from("live_runners").select("id").eq("id", runnerIdRaw).eq("room_id", room.id).maybeSingle();
    if (!runner) return jsonError("응원할 러너를 찾을 수 없습니다.");
    runnerId = runnerIdRaw;
  }

  // 도배 방지: 같은 이름이 4초 안에 '같은 반응·같은 내용'을 또 보내면 잠시 막고, 방 전체가 10초에 30개를 넘으면 막는다
  const nowMs = Date.now();
  const [dupRes, recentRes] = await Promise.all([
    db
      .from("live_cheers")
      .select("emoji, message")
      .eq("room_id", room.id)
      .eq("author_name", authorName)
      .gte("created_at", new Date(nowMs - 4000).toISOString())
      .limit(10),
    db
      .from("live_cheers")
      .select("id", { count: "exact", head: true })
      .eq("room_id", room.id)
      .gte("created_at", new Date(nowMs - 10000).toISOString()),
  ]);
  const duplicate = ((dupRes.data ?? []) as { emoji: string | null; message: string | null }[]).some(
    (c) => (c.emoji ?? null) === emoji && (c.message ?? null) === message,
  );
  if (duplicate) return jsonError("방금 같은 응원을 보냈어요. 잠시 후 다시 보내 주세요.", 429);
  if ((recentRes.count ?? 0) >= 30) return jsonError("응원이 너무 많아요. 잠시 후 다시 보내 주세요.", 429);

  const { data, error } = await db
    .from("live_cheers")
    .insert({
      room_id: room.id,
      runner_id: runnerId,
      author_name: authorName,
      message,
      emoji,
    })
    .select("*")
    .single();
  if (error || !data) {
    console.error("[live-tracking] add cheer", error?.message);
    return jsonError("응원을 남기지 못했습니다.", 500);
  }
  return jsonOk({ cheer: normalizeLiveCheerRow(data as Record<string, unknown>) }, 201);
}
