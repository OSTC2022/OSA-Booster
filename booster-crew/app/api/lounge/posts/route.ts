import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { isLoungeCategory } from "@/lib/lounge";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 전체 광장 글 작성 — 로그인한 크루원이면 소속 크루와 무관하게 작성 가능 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  const body = await readJsonBody(request);
  const category = str(body.category);
  if (!isLoungeCategory(category)) return jsonError("게시판을 선택해 주세요.");
  const title = str(body.title);
  const content = str(body.content);
  if (title.length < 2 || title.length > 120) return jsonError("제목을 2~120자로 입력해 주세요.");
  if (content.length > 5000) return jsonError("내용은 5000자 이하로 입력해 주세요.");
  const pinned = body.pinned === true && isPlatformAdmin(member);

  const db = getDb();
  const { data, error } = await db
    .from("crew_lounge_posts")
    .insert({ author_id: member.id, category, title, content, pinned })
    .select("*")
    .single();
  if (error || !data) return jsonError(error?.message ?? "글을 저장하지 못했습니다.", 500);
  return jsonOk({ post: data });
}
