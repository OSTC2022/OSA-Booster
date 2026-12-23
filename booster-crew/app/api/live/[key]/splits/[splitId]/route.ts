import { jsonError, jsonOk, requireSession } from "@/lib/api";
import { canRecordRunnerSplit, normalizeLiveRunnerRow, resolveLiveRoom } from "@/lib/live-tracking-data";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ key: string; splitId: string }> };

/** 구간 통과 기록 삭제 — 방장·크루 운영진·관리자 또는 러너 본인 */
export async function DELETE(_request: Request, { params }: RouteContext) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { key, splitId } = await params;
  const room = await resolveLiveRoom(key);
  if (!room) return jsonError("응원방을 찾을 수 없습니다.", 404);

  const db = getDb();
  const { data: split } = await db.from("live_splits").select("*").eq("id", splitId).maybeSingle();
  if (!split) return jsonError("통과 기록을 찾을 수 없습니다.", 404);
  const splitRow = split as Record<string, unknown>;

  const { data: runnerRow } = await db
    .from("live_runners")
    .select("*")
    .eq("id", String(splitRow.runner_id ?? ""))
    .eq("room_id", room.id)
    .maybeSingle();
  if (!runnerRow) return jsonError("통과 기록을 찾을 수 없습니다.", 404);

  const runner = normalizeLiveRunnerRow(runnerRow as Record<string, unknown>);
  if (!canRecordRunnerSplit(auth.session, room, runner)) {
    return jsonError("이 통과 기록을 삭제할 권한이 없습니다.", 403);
  }

  const { error } = await db.from("live_splits").delete().eq("id", splitId);
  if (error) {
    console.error("[live-tracking] delete split", error.message);
    return jsonError("통과 기록을 삭제하지 못했습니다.", 500);
  }
  return jsonOk({ deleted: true });
}
