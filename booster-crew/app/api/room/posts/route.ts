import { after } from "next/server";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { checkPostRateLimit } from "@/lib/anti-spam";
import { isApprovedMember, isCrewAdmin } from "@/lib/auth";
import { nextPinOrder } from "@/lib/pin-order";
import { parseRoomPostBody } from "@/lib/room-validate";
import { notifySubscribers } from "@/lib/social";
import { getDb } from "@/lib/supabase";
import type { CrewPostRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 크루방 글 작성 — 해당 크루 크루원만. 공지·고정은 크루장/매니저만. */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;
  if (!isApprovedMember(member)) return jsonError("가입 승인 후 크루방을 이용할 수 있습니다.", 403);

  const body = await readJsonBody(request);
  const crewId = str(body.crewId);
  if (!crewId || crewId !== member.crew_id) {
    return jsonError("이 크루의 크루원만 글을 쓸 수 있습니다.", 403);
  }
  const parsed = parseRoomPostBody(body);
  if (!parsed.ok) return jsonError(parsed.error);
  const value = parsed.value;

  if ((value.category === "notice" || value.pinned) && !isCrewAdmin(member)) {
    return jsonError("공지 작성과 상단 고정은 크루장·운영진만 할 수 있습니다.", 403);
  }
  if (value.category !== "notice") value.pinned = value.pinned && isCrewAdmin(member);

  // 도배 방지·글쓰기 제한 (실제 DB 작성 이력 기준)
  const guard = await checkPostRateLimit(member, { title: value.title, content: value.content });
  if (!guard.ok) return jsonError(guard.error, guard.status);

  const pinOrder = value.pinned ? await nextPinOrder({ crewId }) : 0;
  const db = getDb();
  const { data, error } = await db
    .from("crew_posts")
    .insert({ ...value, crew_id: crewId, author_id: member.id, pin_order: pinOrder })
    .select("*")
    .single();
  if (error || !data) return jsonError(error?.message ?? "글을 저장하지 못했습니다.", 500);
  const created = data as CrewPostRow;

  // 구독자에게 인앱 알림 — 응답을 막지 않도록 after() 로 비차단 INSERT
  after(async () => {
    await notifySubscribers({
      authorId: member.id,
      authorName: member.name,
      title: `${member.name} 님이 크루방에 새 글을 올렸어요`,
      body: created.title,
      linkUrl: `/crews/${crewId}/room/${created.id}`,
    });
  });

  return jsonOk({ post: created });
}
