import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession } from "@/lib/api";
import { isCrewAdmin, isPlatformAdmin, resolveManagedCrew } from "@/lib/auth";
import { loadCrewBadges } from "@/lib/crew-badges-server";
import {
  CREW_CARD_MAX_PICKED_BADGES,
  crewCardTierLockLabel,
  getCrewGlow,
  getCrewTopColor,
  isCrewCardTierUnlocked,
  parseCrewCardCustomization,
} from "@/lib/crew-card-custom";
import { invalidateTtlCache } from "@/lib/server-cache";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * MY CREW 카드 꾸미기 저장 (크루장·운영진·플랫폼 관리자)
 *  · 요청: { crewId, topColor, glow, badgeIds[] } → crews.card_customization JSONB
 *  · 해금 조건(크루 뱃지 3개 / 6개 / 10개)을 서버에서 재검증한다.
 *  · 대표 크루 뱃지는 획득한 크루 뱃지(31종) 중 최대 3개만 저장한다.
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = (await readJsonBody(request)) as Record<string, unknown>;
  const crewId = typeof body.crewId === "string" ? body.crewId.trim() : "";

  const managed = await resolveManagedCrew(auth.session, crewId);
  if (!managed) return jsonError("소속 크루가 없습니다.", 403);
  const { member, crew } = managed;
  if (!(isCrewAdmin(member) || isPlatformAdmin(member))) {
    return jsonError("크루장·운영진만 크루 카드를 꾸밀 수 있습니다.", 403);
  }

  const parsed = parseCrewCardCustomization(body);
  // 운영자(총관리자) 테스터 혜택 — card_customization.adminUnlockAll === true 면 잠금 조건 없이 모든 옵션 저장 허용
  const existing = parseCrewCardCustomization(crew.card_customization);
  const unlockAll = existing.adminUnlockAll === true;
  const db = getDb();
  const { badges } = await loadCrewBadges(db, { id: crew.id, name: crew.name });
  const earned = badges.filter((b) => b.earned);
  const stats = { earnedBadges: earned.length, unlockAll };

  const top = getCrewTopColor(parsed.topColor);
  if (!isCrewCardTierUnlocked(top.tier, stats)) {
    return jsonError(`아직 잠긴 포인트 색상입니다. ${crewCardTierLockLabel(top.tier)}`, 403);
  }
  const glow = getCrewGlow(parsed.glow);
  if (!isCrewCardTierUnlocked(glow.tier, stats)) {
    return jsonError(`아직 잠긴 테두리·글로우입니다. ${crewCardTierLockLabel(glow.tier)}`, 403);
  }

  const earnedIds = new Set(earned.map((b) => b.id));
  const badgeIds: string[] = [];
  for (const id of parsed.badgeIds) {
    if (!earnedIds.has(id) || badgeIds.includes(id)) continue;
    badgeIds.push(id);
    if (badgeIds.length >= CREW_CARD_MAX_PICKED_BADGES) break;
  }

  const next = {
    topColor: top.id,
    glow: glow.id,
    badgeIds,
    hidden: parsed.hidden,
    memberVisibility: parsed.memberVisibility,
    // 운영자 해금 플래그·메모는 꾸미기 저장 때도 그대로 보존한다
    ...(unlockAll ? { adminUnlockAll: true } : {}),
    ...(existing.unlockNote ? { unlockNote: existing.unlockNote } : {}),
  };

  const { error } = await db
    .from("crews")
    .update({ card_customization: next, updated_at: new Date().toISOString() })
    .eq("id", crew.id);
  if (error) {
    console.error("[crew/card-style] update", error.message);
    return jsonError("카드 꾸미기를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }

  // 홈 MY CREW · 크루방 히어로 · /crew 라이브 · 광장 상세 모달이 즉시 최신 꾸미기로 보이도록 캐시 무효화
  revalidatePath("/", "layout");
  revalidatePath("/home");
  revalidatePath("/crew");
  revalidatePath("/lounge");
  revalidatePath("/hall");
  revalidatePath(`/crews/${crew.id}`);
  revalidatePath(`/crews/${crew.id}/room`);
  // 같은 인스턴스의 TTL 디렉터리 캐시도 즉시 비워 /home · 크루방 · 광장이 저장 직후 최신 꾸미기로 보이게 한다
  invalidateTtlCache("crew-directory");
  return jsonOk({ cardCustomization: next, stats });
}
