import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession } from "@/lib/api";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 내 러닝 기록 공개 / 비공개 설정 (본인만)
 *  · true  공개(기본) — 다른 크루원의 멤버 프로필 카드(GET /api/members/[id])에 최근 러닝 기록 표시
 *  · false 비공개 — 프로필 카드의 '최근 러닝 기록' 목록을 서버에서 비워 내려준다
 *  · 본인 /me 화면의 기록 목록·마일리지 합계·PB는 공개 여부와 무관하게 그대로 보인다.
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  const body = await readJsonBody(request);
  if (typeof body.recordsPublic !== "boolean") {
    return jsonError("공개 여부 값을 확인해 주세요.");
  }
  const recordsPublic = body.recordsPublic;

  const db = getDb();
  const { error } = await db
    .from("crew_members")
    .update({ records_public: recordsPublic, updated_at: new Date().toISOString() })
    .eq("id", member.id);
  if (error) {
    console.error("[me/records-visibility] update", error.message);
    return jsonError("공개 설정을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", 500);
  }

  revalidatePath("/me");
  revalidatePath("/account");
  return jsonOk({ recordsPublic });
}
