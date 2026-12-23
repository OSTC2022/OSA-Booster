import { jsonError, jsonOk, num, readJsonBody, requireSession, str } from "@/lib/api";
import { LIVE_RUNNER_COLORS } from "@/lib/live-tracking";
import {
  canManageLiveRoom,
  normalizeLiveRunnerRow,
  resolveLiveRoom,
} from "@/lib/live-tracking-data";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ key: string; runnerId: string }> };

async function findRunner(roomId: string, runnerId: string) {
  const { data } = await getDb().from("live_runners").select("*").eq("id", runnerId).eq("room_id", roomId).maybeSingle();
  return data as Record<string, unknown> | null;
}

/** 러너 정보 수정 — 방장·크루 운영진·플랫폼 관리자만 */
export async function PATCH(request: Request, { params }: RouteContext) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { key, runnerId } = await params;
  const room = await resolveLiveRoom(key);
  if (!room) return jsonError("응원방을 찾을 수 없습니다.", 404);
  if (!canManageLiveRoom(auth.session, room)) return jsonError("러너를 수정할 권한이 없습니다.", 403);
  const runner = await findRunner(room.id, runnerId);
  if (!runner) return jsonError("러너를 찾을 수 없습니다.", 404);

  const body = await readJsonBody(request);
  const has = (field: string) => Object.prototype.hasOwnProperty.call(body, field);
  const update: Record<string, unknown> = {};

  if (has("displayName")) {
    const displayName = str(body.displayName).replace(/\s+/g, " ");
    if (displayName.length < 1 || displayName.length > 30) return jsonError("이름을 1~30자로 입력해 주세요.");
    update.display_name = displayName;
  }
  if (has("bibNumber")) {
    const bibNumber = str(body.bibNumber).replace(/\s+/g, "");
    if (bibNumber.length < 1 || bibNumber.length > 12) return jsonError("배번을 1~12자로 입력해 주세요.");
    update.bib_number = bibNumber;
  }
  if (has("targetPaceSecPerKm")) {
    const raw = body.targetPaceSecPerKm;
    if (raw === null || raw === undefined || raw === "") {
      update.target_pace_sec_per_km = null;
    } else {
      const n = num(raw);
      if (n == null || n < 120 || n > 1800) return jsonError("목표 페이스를 2:00~30:00/km 사이로 입력해 주세요.");
      update.target_pace_sec_per_km = Math.round(n);
    }
  }
  if (has("startOffsetSec")) {
    const n = num(body.startOffsetSec);
    if (n == null || n < 0 || n > 86400) return jsonError("출발 오프셋은 0~86400초(24시간) 사이로 입력해 주세요.");
    update.start_offset_sec = Math.round(n);
  }
  if (has("color")) {
    const color = str(body.color).toLowerCase();
    if (!LIVE_RUNNER_COLORS.includes(color as (typeof LIVE_RUNNER_COLORS)[number])) {
      return jsonError("색상을 선택해 주세요.");
    }
    update.color = color;
  }
  if (Object.keys(update).length === 0) return jsonError("변경할 내용이 없습니다.");

  const { data, error } = await getDb().from("live_runners").update(update).eq("id", runnerId).select("*").single();
  if (error || !data) {
    if (error?.code === "23505") return jsonError("이미 같은 배번이 등록되어 있습니다.", 409);
    console.error("[live-tracking] update runner", error?.message);
    return jsonError("러너 정보를 저장하지 못했습니다.", 500);
  }
  return jsonOk({ runner: normalizeLiveRunnerRow(data as Record<string, unknown>) });
}

/** 러너 삭제(통과 기록도 함께 삭제) — 방장·크루 운영진·플랫폼 관리자만 */
export async function DELETE(_request: Request, { params }: RouteContext) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { key, runnerId } = await params;
  const room = await resolveLiveRoom(key);
  if (!room) return jsonError("응원방을 찾을 수 없습니다.", 404);
  if (!canManageLiveRoom(auth.session, room)) return jsonError("러너를 삭제할 권한이 없습니다.", 403);
  const runner = await findRunner(room.id, runnerId);
  if (!runner) return jsonError("러너를 찾을 수 없습니다.", 404);

  const { error } = await getDb().from("live_runners").delete().eq("id", runnerId);
  if (error) {
    console.error("[live-tracking] delete runner", error.message);
    return jsonError("러너를 삭제하지 못했습니다.", 500);
  }
  return jsonOk({ deleted: true });
}
