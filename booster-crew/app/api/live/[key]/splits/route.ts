import { jsonError, jsonOk, num, readJsonBody, requireSession, str } from "@/lib/api";
import {
  checkpointOptions,
  cleanCheerText,
  parsePassedAtInput,
  type LiveRunner,
} from "@/lib/live-tracking";
import {
  canRecordRunnerSplit,
  normalizeLiveRunnerRow,
  normalizeLiveSplitRow,
  resolveLiveRoom,
} from "@/lib/live-tracking-data";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ key: string }> };

/** 체크포인트 km 를 대회 거리 기준 표준 눈금(5·10·15·21.1·30·35·골인)에 맞춰 정리 */
function snapCheckpointKm(value: number, distanceKm: number): number {
  const options = checkpointOptions(distanceKm);
  let best = options[options.length - 1];
  let bestDiff = Infinity;
  for (const opt of options) {
    const diff = Math.abs(opt.km - value);
    if (diff < bestDiff) {
      best = opt;
      bestDiff = diff;
    }
  }
  if (bestDiff <= 0.08) return best.km;
  return Math.round(value * 100) / 100;
}

/**
 * 구간 통과 기록 추가·수정(같은 체크포인트는 덮어쓰기) — 방장·크루 운영진·관리자 또는 러너 본인
 * body: { runnerId, checkpointKm, passedAt(ISO 또는 KST datetime-local), note? }
 */
export async function POST(request: Request, { params }: RouteContext) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { key } = await params;
  const room = await resolveLiveRoom(key);
  if (!room) return jsonError("응원방을 찾을 수 없습니다.", 404);

  const body = await readJsonBody(request);
  const runnerId = str(body.runnerId);
  if (!runnerId) return jsonError("러너를 선택해 주세요.");

  const db = getDb();
  const { data: runnerRow } = await db.from("live_runners").select("*").eq("id", runnerId).eq("room_id", room.id).maybeSingle();
  if (!runnerRow) return jsonError("러너를 찾을 수 없습니다.", 404);
  const runner: LiveRunner = normalizeLiveRunnerRow(runnerRow as Record<string, unknown>);
  if (!canRecordRunnerSplit(auth.session, room, runner)) {
    return jsonError("이 러너의 통과 기록을 입력할 권한이 없습니다.", 403);
  }

  const kmRaw = num(body.checkpointKm);
  if (kmRaw == null || kmRaw <= 0) return jsonError("통과 지점(km)을 입력해 주세요.");
  if (kmRaw > room.distance_km + 0.05 || kmRaw > 500) return jsonError("통과 지점이 대회 거리를 넘을 수 없습니다.");
  const checkpointKm = snapCheckpointKm(kmRaw, room.distance_km);

  const passedAt = parsePassedAtInput(body.passedAt);
  if (!passedAt) return jsonError("통과 시각을 올바르게 입력해 주세요.");

  const note = cleanCheerText(body.note, 120) || null;

  // 이 엔드포인트는 직접 입력(manual)만 — 공식 계측사 연동은 서버 어댑터(lib/live-tracking-adapter.ts)에서 처리
  const { data, error } = await db
    .from("live_splits")
    .upsert(
      {
        runner_id: runner.id,
        checkpoint_km: checkpointKm,
        passed_at: passedAt,
        source: "manual",
        note,
      },
      { onConflict: "runner_id,checkpoint_km" },
    )
    .select("*")
    .single();
  if (error || !data) {
    console.error("[live-tracking] upsert split", error?.message);
    return jsonError("통과 기록을 저장하지 못했습니다.", 500);
  }
  return jsonOk({ split: normalizeLiveSplitRow(data as Record<string, unknown>) });
}
