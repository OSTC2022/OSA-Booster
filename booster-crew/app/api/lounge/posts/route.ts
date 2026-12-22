import { after } from "next/server";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { checkPostRateLimit } from "@/lib/anti-spam";
import { isPlatformAdmin } from "@/lib/auth";
import { isLoungeCategory } from "@/lib/lounge";
import { MAX_POST_IMAGES, parseImageUrls } from "@/lib/media-shared";
import { nextLoungePinOrder } from "@/lib/pin-order";
import { notifySubscribers } from "@/lib/social";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** 전체 광장 글 작성 — 로그인한 크루원이면 소속 크루와 무관하게 작성 가능 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;
  const admin = isPlatformAdmin(member);

  const body = await readJsonBody(request);
  const category = str(body.category);
  if (!isLoungeCategory(category)) return jsonError("게시판을 선택해 주세요.");
  if (category === "notice" && !admin) {
    return jsonError("공지 작성은 플랫폼 총관리자만 할 수 있습니다.", 403);
  }
  const title = str(body.title);
  const content = str(body.content);
  if (title.length < 2 || title.length > 120) return jsonError("제목을 2~120자로 입력해 주세요.");
  if (content.length > 5000) return jsonError("내용은 5000자 이하로 입력해 주세요.");

  const images = parseImageUrls(body.images);
  if (images.length > MAX_POST_IMAGES) {
    return jsonError(`사진은 최대 ${MAX_POST_IMAGES}장까지 첨부할 수 있습니다.`);
  }

  // 도배 방지·글쓰기 제한 (플랫폼 총관리자는 공지·운영 목적 예외)
  const guard = await checkPostRateLimit(member, { title, content });
  if (!guard.ok) return jsonError(guard.error, guard.status);

  const pinned = admin && (category === "notice" || body.pinned === true);
  const pinOrder = pinned ? await nextLoungePinOrder() : 0;

  const db = getDb();
  const { data, error } = await db
    .from("crew_lounge_posts")
    .insert({ author_id: member.id, category, title, content, pinned, pin_order: pinOrder, images })
    .select("*")
    .single();
  if (error || !data) return jsonError(error?.message ?? "글을 저장하지 못했습니다.", 500);
  const created = data as { id: string; title: string };

  // 구독자에게 인앱 알림 — 응답을 막지 않도록 after() 로 비차단 INSERT
  after(async () => {
    await notifySubscribers({
      authorId: member.id,
      authorName: member.name,
      title: `${member.name} 님이 광장에 새 글을 올렸어요`,
      body: created.title,
      linkUrl: `/lounge/${created.id}`,
    });
  });

  return jsonOk({ post: created });
}
