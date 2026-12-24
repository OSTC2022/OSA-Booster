import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { parseCardCustomization } from "@/lib/card-custom";
import { parseCrewCardCustomization } from "@/lib/crew-card-custom";
import { invalidateTtlCache } from "@/lib/server-cache";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 운영자(플랫폼 총관리자) 전용 — 카드 꾸미기 전체 해금(테스터 혜택) 토글
 *  · 요청: { kind: "crew" | "member", id, unlockAll: boolean, note?: string }
 *  · DB 마이그레이션 없이 기존 card_customization JSONB 에 adminUnlockAll: true 를 추가/제거한다.
 *    (다른 꾸미기 값·공개 범위 등은 그대로 보존)
 *  · kind=crew   → crews.card_customization       (MY CREW 카드 꾸미기)
 *  · kind=member → crew_members.card_customization (MY CARD 꾸미기)
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 총관리자만 꾸미기 해금을 바꿀 수 있습니다.", 403);
  }

  const body = (await readJsonBody(request)) as Record<string, unknown>;
  const kind = body.kind === "crew" ? "crew" : body.kind === "member" ? "member" : "";
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const unlockAll = body.unlockAll === true;
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 80) : "";
  if (!kind || !id) return jsonError("대상이 올바르지 않습니다.");

  const db = getDb();
  const nowIso = new Date().toISOString();

  if (kind === "crew") {
    const { data } = await db.from("crews").select("id, name, card_customization").eq("id", id).maybeSingle();
    if (!data) return jsonError("크루를 찾을 수 없습니다.", 404);
    const row = data as { id: string; name: string; card_customization?: unknown };
    const base = parseCrewCardCustomization(row.card_customization);
    const next = {
      topColor: base.topColor,
      glow: base.glow,
      mileageTheme: base.mileageTheme,
      badgeIds: base.badgeIds,
      hidden: base.hidden,
      memberVisibility: base.memberVisibility,
      ddaySetting: base.ddaySetting,
      ...(unlockAll ? { adminUnlockAll: true } : {}),
      ...(unlockAll && note ? { unlockNote: note } : {}),
    };
    const { error } = await db.from("crews").update({ card_customization: next, updated_at: nowIso }).eq("id", id);
    if (error) {
      console.error("[admin/card-unlock] crew update", error.message);
      return jsonError("꾸미기 해금 상태를 저장하지 못했습니다.", 500);
    }
    invalidateTtlCache("crew-directory");
    revalidatePath("/", "layout");
    revalidatePath("/admin");
    revalidatePath("/home");
    revalidatePath("/lounge");
    revalidatePath("/board");
    revalidatePath("/crews", "layout");
    revalidatePath(`/crews/${id}`);
    revalidatePath(`/crews/${id}/room`);
    return jsonOk({ kind, id, name: row.name, unlockAll, cardCustomization: next });
  }

  const { data } = await db.from("crew_members").select("id, name, card_customization").eq("id", id).maybeSingle();
  if (!data) return jsonError("회원을 찾을 수 없습니다.", 404);
  const row = data as { id: string; name: string; card_customization?: unknown };
  const base = parseCardCustomization(row.card_customization);
  const next = {
    topColor: base.topColor,
    frame: base.frame,
    pbTone: base.pbTone,
    badgeIds: base.badgeIds,
    hidden: base.hidden,
    ...(unlockAll ? { adminUnlockAll: true } : {}),
    ...(unlockAll && note ? { unlockNote: note } : {}),
  };
  const { error } = await db
    .from("crew_members")
    .update({ card_customization: next, updated_at: nowIso })
    .eq("id", id);
  if (error) {
    console.error("[admin/card-unlock] member update", error.message);
    return jsonError("꾸미기 해금 상태를 저장하지 못했습니다.", 500);
  }
  revalidatePath("/", "layout");
  revalidatePath("/admin");
  revalidatePath("/home");
  revalidatePath("/account");
  revalidatePath("/me");
  revalidatePath("/lounge");
  revalidatePath("/board");
  return jsonOk({ kind, id, name: row.name, unlockAll, cardCustomization: next });
}
