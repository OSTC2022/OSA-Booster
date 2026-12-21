import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 내 프로필 수정 — 한 줄 소개 · 개인 PB(5K/10K/하프/풀, 선택 입력) */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  const body = await readJsonBody(request);
  const bio = str(body.bio).slice(0, 200);
  const pb5k = str(body.pb5k).slice(0, 20);
  const pb10k = str(body.pb10k).slice(0, 20);
  const pbHalf = str(body.pbHalf).slice(0, 20);
  const pbFull = str(body.pbFull).slice(0, 20);

  const db = getDb();
  const { error } = await db
    .from("crew_members")
    .update({
      bio: bio || null,
      pb_5k: pb5k || null,
      pb_10k: pb10k || null,
      pb_half: pbHalf || null,
      pb_full: pbFull || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", member.id);
  if (error) return jsonError(error.message, 500);
  return jsonOk();
}
