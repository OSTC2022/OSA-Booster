import { jsonError, jsonOk, num, readJsonBody, requireSession, str } from "@/lib/api";
import { LIVE_MAX_RUNNERS_PER_ROOM, LIVE_RUNNER_COLORS } from "@/lib/live-tracking";
import {
  canManageLiveRoom,
  normalizeLiveRunnerRow,
  pickRunnerColor,
  resolveLiveRoom,
} from "@/lib/live-tracking-data";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ key: string }> };

/** 러너 등록(배번·이름·목표 페이스) — 방장·크루 운영진·플랫폼 관리자만 */
export async function POST(request: Request, { params }: RouteContext) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { key } = await params;
  const room = await resolveLiveRoom(key);
  if (!room) return jsonError("응원방을 찾을 수 없습니다.", 404);
  if (!canManageLiveRoom(auth.session, room)) return jsonError("러너를 등록할 권한이 없습니다.", 403);

  const body = await readJsonBody(request);
  const displayName = str(body.displayName).replace(/\s+/g, " ");
  if (displayName.length < 1 || displayName.length > 30) return jsonError("이름을 1~30자로 입력해 주세요.");
  const bibNumber = str(body.bibNumber).replace(/\s+/g, "");
  if (bibNumber.length < 1 || bibNumber.length > 12) return jsonError("배번을 1~12자로 입력해 주세요.");

  const paceRaw = body.targetPaceSecPerKm;
  let targetPace: number | null = null;
  if (paceRaw !== null && paceRaw !== undefined && paceRaw !== "") {
    const n = num(paceRaw);
    if (n == null || n < 120 || n > 1800) return jsonError("목표 페이스를 2:00~30:00/km 사이로 입력해 주세요.");
    targetPace = Math.round(n);
  }

  let startOffsetSec = 0;
  if (body.startOffsetSec !== null && body.startOffsetSec !== undefined && body.startOffsetSec !== "") {
    const n = num(body.startOffsetSec);
    if (n == null || n < 0 || n > 86400) return jsonError("출발 오프셋은 0~86400초(24시간) 사이로 입력해 주세요.");
    startOffsetSec = Math.round(n);
  }

  const db = getDb();
  const { data: existingRows } = await db.from("live_runners").select("color").eq("room_id", room.id);
  const existing = (existingRows ?? []) as { color: string }[];
  if (existing.length >= LIVE_MAX_RUNNERS_PER_ROOM) {
    return jsonError(`러너는 한 응원방에 최대 ${LIVE_MAX_RUNNERS_PER_ROOM}명까지 등록할 수 있습니다.`);
  }

  const colorRaw = str(body.color).toLowerCase();
  const color = LIVE_RUNNER_COLORS.includes(colorRaw as (typeof LIVE_RUNNER_COLORS)[number])
    ? colorRaw
    : pickRunnerColor(existing);
  const linkSelf = body.linkSelf === true;

  const { data, error } = await db
    .from("live_runners")
    .insert({
      room_id: room.id,
      member_id: linkSelf ? auth.session.member.id : null,
      display_name: displayName,
      bib_number: bibNumber,
      target_pace_sec_per_km: targetPace,
      start_offset_sec: startOffsetSec,
      color,
    })
    .select("*")
    .single();
  if (error || !data) {
    if (error?.code === "23505") return jsonError("이미 같은 배번이 등록되어 있습니다.", 409);
    console.error("[live-tracking] add runner", error?.message);
    return jsonError("러너를 등록하지 못했습니다.", 500);
  }
  return jsonOk({ runner: normalizeLiveRunnerRow(data as Record<string, unknown>) }, 201);
}
