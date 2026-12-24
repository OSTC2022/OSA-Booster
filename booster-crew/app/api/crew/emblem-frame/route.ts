import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin, isPlatformAdmin, resolveManagedCrew } from "@/lib/auth";
import { loadCrewBadges } from "@/lib/crew-badges-server";
import { parseCrewCardCustomization } from "@/lib/crew-card-custom";
import { getCrewDirectory } from "@/lib/crew-directory";
import {
  crewEmblemFrameProgress,
  getCrewEmblemFrame,
  normalizeCrewEmblemFrameId,
  type CrewEmblemStats,
} from "@/lib/crew-emblem-frames";
import { invalidateTtlCache } from "@/lib/server-cache";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 광장 원형 크루 엠블럼 테두리 저장 (크루장·운영진·플랫폼 관리자)
 *  · 요청: { crewId, frame } → crews.emblem_frame TEXT
 *      frame : 'default'(클래식 화이트) | 'crewone' | 'mint' | 'sky' | 'royal' | 'coral' | 'gold' | 'aurora' | 'rose' | 'navy' | 'prism' | 'champion'
 *  · 업적 해금 프리셋(10종)은 서버가 실제 크루 지표로 재검증한다 — 실제 달성하지 못했으면 403 + 해금 조건·현재 진행률 안내.
 *      해금 지표: 승인 크루원 수 · 크루 누적 마일리지 · 정기런 개최 횟수 · 크루 뱃지 획득 수 · 활성 점수 순위 TOP 3
 *  · 운영자 꾸미기 전체 해금(card_customization.adminUnlockAll === true, 기존 테스터 혜택)이면 12종 모두 허용.
 *  · 기본 2종(default · crewone)은 누구나 저장 가능.
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const crewId = str(body.crewId);

  const managed = await resolveManagedCrew(auth.session, crewId);
  if (!managed) return jsonError("소속 크루가 없습니다.", 403);
  const { member, crew } = managed;
  if (!(isCrewAdmin(member) || isPlatformAdmin(member))) {
    return jsonError("크루장·운영진만 원형 테두리를 바꿀 수 있습니다.", 403);
  }

  const rawFrame = typeof body.frame === "string" ? body.frame.trim() : "";
  const frameId = normalizeCrewEmblemFrameId(rawFrame);
  if (!frameId) {
    return jsonError("알 수 없는 테두리 프리셋입니다. 다시 선택해 주세요.", 400);
  }

  const db = getDb();
  // 실제 크루 업적 지표 — 크루 뱃지 31종 판정과 같은 실측 통계(승인 크루원 수·누적 km·정기런·출석·뱃지 수)
  const [{ badges, stats: badgeStats }, directory] = await Promise.all([
    loadCrewBadges(db, { id: crew.id, name: crew.name }),
    getCrewDirectory().catch(() => null),
  ]);
  const earnedBadges = badges.filter((b) => b.earned).length;
  const dirEntry = directory?.entries.find((e) => e.id === crew.id) ?? null;
  const existing = parseCrewCardCustomization(crew.card_customization);
  const unlockAll = existing.adminUnlockAll === true;

  const emblemStats: CrewEmblemStats = {
    memberCount: badgeStats.memberCount,
    totalKm: badgeStats.totalKm,
    regularRunCount: badgeStats.regularRunCount,
    attendanceCount: badgeStats.attendanceCount,
    earnedBadges,
    scoreRank: dirEntry?.emblemStats.scoreRank ?? null,
    totalCrews: directory?.entries.length ?? null,
    ...(unlockAll ? { unlockAll: true } : {}),
  };

  const frame = getCrewEmblemFrame(frameId);
  const progress = crewEmblemFrameProgress(frame, emblemStats);
  if (!progress.unlocked) {
    return jsonError(
      `아직 잠긴 테두리입니다. 「${frame.label}」 해금 조건: ${progress.condition} — ${progress.progressText}`,
      403,
      {
        frame: frame.id,
        reason: "locked",
        unlock: {
          condition: progress.condition,
          progressText: progress.progressText,
          pct: progress.pct,
          remaining: progress.remaining,
          remainText: progress.remainText,
        },
        emblemStats,
      },
    );
  }

  const { error } = await db
    .from("crews")
    .update({ emblem_frame: frame.id, updated_at: new Date().toISOString() })
    .eq("id", crew.id);
  if (error) {
    console.error("[crew/emblem-frame] update", error.message);
    return jsonError("테두리를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }

  // 광장 그리드·상세 모달·홈 · 크루방 · /crew 즉시 반영
  revalidatePath("/", "layout");
  revalidatePath("/home");
  revalidatePath("/crew");
  revalidatePath("/lounge");
  revalidatePath("/hall");
  revalidatePath(`/crews/${crew.id}`);
  revalidatePath(`/crews/${crew.id}/room`);
  invalidateTtlCache("crew-directory");

  return jsonOk({
    emblemFrame: frame.id,
    emblemStats,
    unlock: {
      unlocked: true,
      condition: progress.condition,
      progressText: progress.progressText,
      pct: progress.pct,
    },
  });
}
