import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin } from "@/lib/auth";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 크루 정보(이름·소개·색상) 수정 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member, crew } = auth.session;
  if (!isCrewAdmin(member)) return jsonError("크루장만 크루 정보를 바꿀 수 있습니다.", 403);

  const body = await readJsonBody(request);
  const name = str(body.name);
  const tagline = str(body.tagline).slice(0, 80);
  const color = /^#[0-9a-fA-F]{6}$/.test(str(body.color)) ? str(body.color) : crew.color;
  if (name.length < 2 || name.length > 30) return jsonError("크루 이름을 2~30자로 입력해 주세요.");

  const db = getDb();
  const { error } = await db
    .from("crews")
    .update({ name, tagline: tagline || null, color, updated_at: new Date().toISOString() })
    .eq("id", crew.id);
  if (error) return jsonError(error.message, 500);
  return jsonOk();
}
