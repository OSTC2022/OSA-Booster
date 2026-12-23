import { getDb } from "@/lib/supabase";
import { hasBlockedMember } from "@/lib/blocks";

/**
 * 크루원 소셜 — 프로필 카드 좋아요 · 작성자 글 알림 구독 · 인앱 알림(🔔)
 *  · crew_profile_likes      : 프로필 카드 좋아요 (대상 · 누른 회원 unique)
 *  · crew_author_subscriptions: 작성자 글 알림 구독 (작성자 · 구독자 unique)
 *  · crew_notifications      : 인앱 알림함
 *  · 테이블은 RLS 전면 차단 → 이 모듈(서버)에서만 접근한다.
 */

export type MemberSocialState = {
  likeCount: number;
  likedByMe: boolean;
  subscriberCount: number;
  subscribedByMe: boolean;
  isSelf: boolean;
  blockedByMe: boolean;
};

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
  actorName: string | null;
  actorAvatarUrl: string | null;
};

type CountResult = { count: number | null };

function countOf(res: unknown): number {
  return (res as CountResult | null)?.count ?? 0;
}

/** 프로필 카드의 좋아요·구독 상태를 한 번에 조회 (4개 경량 조회 병렬) */
export async function getMemberSocialState(
  targetMemberId: string,
  viewerId: string | null,
): Promise<MemberSocialState> {
  const db = getDb();
  const [likesRes, subsRes, likedRes, subRes, blockedByMe] = await Promise.all([
    db
      .from("crew_profile_likes")
      .select("id", { count: "exact", head: true })
      .eq("target_member_id", targetMemberId),
    db
      .from("crew_author_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("author_member_id", targetMemberId),
    viewerId
      ? db
          .from("crew_profile_likes")
          .select("id")
          .eq("target_member_id", targetMemberId)
          .eq("liker_member_id", viewerId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    viewerId
      ? db
          .from("crew_author_subscriptions")
          .select("id")
          .eq("author_member_id", targetMemberId)
          .eq("subscriber_member_id", viewerId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    hasBlockedMember(viewerId, targetMemberId),
  ]);
  return {
    likeCount: countOf(likesRes),
    likedByMe: Boolean((likedRes as { data?: { id?: string } | null }).data?.id),
    subscriberCount: countOf(subsRes),
    subscribedByMe: Boolean((subRes as { data?: { id?: string } | null }).data?.id),
    isSelf: Boolean(viewerId && viewerId === targetMemberId),
    blockedByMe,
  };
}

export type ToggleResult =
  | { ok: true; liked?: boolean; likeCount?: number; subscribed?: boolean; subscriberCount?: number }
  | { ok: false; error: string; status?: number };

/** 프로필 카드 ❤️ 좋아요 토글 — 본인 카드도 허용(요청: 내 카드 눌러서 좋아요) */
export async function toggleProfileLike(likerId: string, targetId: string): Promise<ToggleResult> {
  const db = getDb();
  const { data: target } = await db.from("crew_members").select("id").eq("id", targetId).maybeSingle();
  if (!target) return { ok: false, error: "회원을 찾을 수 없습니다.", status: 404 };

  const { data: existing } = await db
    .from("crew_profile_likes")
    .select("id")
    .eq("target_member_id", targetId)
    .eq("liker_member_id", likerId)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await db.from("crew_profile_likes").delete().eq("id", existing.id);
    if (error) return { ok: false, error: "좋아요를 취소하지 못했습니다.", status: 500 };
  } else {
    const { error } = await db
      .from("crew_profile_likes")
      .insert({ target_member_id: targetId, liker_member_id: likerId });
    if (error && error.code !== "23505") {
      console.error("[social] like insert", error.message);
      return { ok: false, error: "좋아요를 저장하지 못했습니다.", status: 500 };
    }
  }

  const { count } = await db
    .from("crew_profile_likes")
    .select("id", { count: "exact", head: true })
    .eq("target_member_id", targetId);
  return { ok: true, liked: !existing?.id, likeCount: count ?? 0 };
}

/** 🔔 작성자 글 알림 구독 토글 — 본인 구독은 불가 */
export async function toggleAuthorSubscription(
  subscriberId: string,
  authorId: string,
): Promise<ToggleResult> {
  if (subscriberId === authorId) {
    return { ok: false, error: "내 글은 직접 쓰니 팔로우할 필요가 없어요.", status: 400 };
  }
  const db = getDb();
  const { data: author } = await db.from("crew_members").select("id").eq("id", authorId).maybeSingle();
  if (!author) return { ok: false, error: "회원을 찾을 수 없습니다.", status: 404 };

  const { data: existing } = await db
    .from("crew_author_subscriptions")
    .select("id")
    .eq("author_member_id", authorId)
    .eq("subscriber_member_id", subscriberId)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await db.from("crew_author_subscriptions").delete().eq("id", existing.id);
    if (error) return { ok: false, error: "팔로우를 해제하지 못했습니다.", status: 500 };
  } else {
    const { error } = await db
      .from("crew_author_subscriptions")
      .insert({ author_member_id: authorId, subscriber_member_id: subscriberId });
    if (error && error.code !== "23505") {
      console.error("[social] subscribe insert", error.message);
      return { ok: false, error: "팔로우를 저장하지 못했습니다.", status: 500 };
    }
  }

  const { count } = await db
    .from("crew_author_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("author_member_id", authorId);
  return { ok: true, subscribed: !existing?.id, subscriberCount: count ?? 0 };
}

type RawNotificationRow = {
  id: string;
  actor_member_id: string | null;
  type: string;
  title: string;
  body: string | null;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
};

/** 인앱 알림 목록 + 미읽음 개수 — 목록은 최신순 최대 20개 */
export async function listNotifications(
  memberId: string,
  limit = 20,
): Promise<{ items: NotificationItem[]; unreadCount: number }> {
  const db = getDb();
  try {
    const [listRes, countRes] = await Promise.all([
      db
        .from("crew_notifications")
        .select("id, actor_member_id, type, title, body, link_url, is_read, created_at")
        .eq("member_id", memberId)
        .order("created_at", { ascending: false })
        .limit(limit),
      db
        .from("crew_notifications")
        .select("id", { count: "exact", head: true })
        .eq("member_id", memberId)
        .eq("is_read", false),
    ]);
    if (listRes.error) {
      console.error("[social] listNotifications", listRes.error.message);
      return { items: [], unreadCount: countOf(countRes) };
    }
    const rows = (listRes.data as RawNotificationRow[] | null) ?? [];
    const actorIds = Array.from(new Set(rows.map((r) => r.actor_member_id).filter((v): v is string => Boolean(v))));
    const actorMap = new Map<string, { name: string; avatarUrl: string | null }>();
    if (actorIds.length > 0) {
      const { data: actors } = await db
        .from("crew_members")
        .select("id, name, avatar_url")
        .in("id", actorIds);
      for (const a of (actors as { id: string; name: string; avatar_url: string | null }[]) ?? []) {
        actorMap.set(a.id, { name: a.name, avatarUrl: a.avatar_url ?? null });
      }
    }
    return {
      items: rows.map((r) => ({
        id: r.id,
        type: r.type,
        title: r.title,
        body: r.body,
        linkUrl: r.link_url,
        isRead: Boolean(r.is_read),
        createdAt: r.created_at,
        actorName: r.actor_member_id ? (actorMap.get(r.actor_member_id)?.name ?? null) : null,
        actorAvatarUrl: r.actor_member_id ? (actorMap.get(r.actor_member_id)?.avatarUrl ?? null) : null,
      })),
      unreadCount: countOf(countRes),
    };
  } catch (error) {
    console.error("[social] listNotifications", error instanceof Error ? error.message : error);
    return { items: [], unreadCount: 0 };
  }
}

/** 헤더 종(🔔) 배지용 미읽음 개수 — 실패해도 화면은 그대로 뜬다 */
export async function getUnreadNotificationCount(memberId: string): Promise<number> {
  try {
    const db = getDb();
    const { count } = await db
      .from("crew_notifications")
      .select("id", { count: "exact", head: true })
      .eq("member_id", memberId)
      .eq("is_read", false);
    return count ?? 0;
  } catch {
    return 0;
  }
}

/** 알림 읽음 처리 — id 지정 시 1건, all=true 시 전체 */
export async function markNotificationsRead(
  memberId: string,
  options: { id?: string; all?: boolean },
): Promise<{ unreadCount: number }> {
  const db = getDb();
  if (options.all) {
    await db.from("crew_notifications").update({ is_read: true }).eq("member_id", memberId).eq("is_read", false);
  } else if (options.id) {
    await db
      .from("crew_notifications")
      .update({ is_read: true })
      .eq("member_id", memberId)
      .eq("id", options.id)
      .eq("is_read", false);
  }
  const { count } = await db
    .from("crew_notifications")
    .select("id", { count: "exact", head: true })
    .eq("member_id", memberId)
    .eq("is_read", false);
  return { unreadCount: count ?? 0 };
}

/**
 * 구독자에게 작성자 새 글 인앱 알림 INSERT (non-blocking — 라우트에서 after() 로 호출)
 *  · 작성자 본인 제외
 *  · 알림 INSERT 실패는 본 요청에 영향 없음
 */
export async function notifySubscribers(input: {
  authorId: string;
  authorName: string;
  type?: string;
  title?: string;
  body?: string | null;
  linkUrl?: string | null;
}): Promise<number> {
  try {
    const db = getDb();
    const { data: subs, error } = await db
      .from("crew_author_subscriptions")
      .select("subscriber_member_id")
      .eq("author_member_id", input.authorId);
    if (error) {
      console.warn("[social] notifySubscribers lookup", error.message);
      return 0;
    }
    const recipients = Array.from(
      new Set(
        ((subs as { subscriber_member_id: string }[] | null) ?? [])
          .map((s) => s.subscriber_member_id)
          .filter((id): id is string => Boolean(id) && id !== input.authorId),
      ),
    );
    if (recipients.length === 0) return 0;
    const rows = recipients.map((memberId) => ({
      member_id: memberId,
      actor_member_id: input.authorId,
      type: input.type ?? "author_post",
      title: (input.title ?? `${input.authorName} 님이 새 글을 올렸어요`).slice(0, 120),
      body: input.body ? input.body.slice(0, 200) : null,
      link_url: input.linkUrl ?? null,
    }));
    const { error: insertError } = await db.from("crew_notifications").insert(rows);
    if (insertError) {
      console.warn("[social] notifySubscribers insert", insertError.message);
      return 0;
    }
    return rows.length;
  } catch (error) {
    console.warn("[social] notifySubscribers", error instanceof Error ? error.message : error);
    return 0;
  }
}

/**
 * 크루 가입 신청 알림 — 해당 크루의 크루장·운영진 전원에게 crew_notifications INSERT
 *  · type='join_request' · 클릭 시 /crew?crewId=...&tab=approvals#approvals (가입 승인 탭 직행)
 *  · 실패해도 가입 신청 자체에는 영향 없음(non-blocking)
 */
export async function notifyCrewJoinRequest(input: {
  crewId: string;
  crewName: string;
  actorMemberId: string;
  actorName: string;
}): Promise<number> {
  try {
    const db = getDb();
    const ids = new Set<string>();
    const { data: legacyAdmins } = await db
      .from("crew_members")
      .select("id")
      .eq("crew_id", input.crewId)
      .eq("join_status", "approved")
      .in("crew_role", ["owner", "manager"]);
    for (const r of (legacyAdmins as { id: string }[] | null) ?? []) if (r.id) ids.add(r.id);
    const { data: membershipAdmins } = await db
      .from("crew_memberships")
      .select("member_id")
      .eq("crew_id", input.crewId)
      .eq("join_status", "approved")
      .in("role", ["owner", "manager"]);
    for (const r of (membershipAdmins as { member_id: string }[] | null) ?? []) if (r.member_id) ids.add(r.member_id);
    ids.delete(input.actorMemberId);
    if (ids.size === 0) return 0;
    const rows = Array.from(ids).map((memberId) => ({
      member_id: memberId,
      actor_member_id: input.actorMemberId,
      type: "join_request",
      title: `${input.actorName}님이 '${input.crewName}' 가입을 신청했습니다.`.slice(0, 120),
      body: "가입 승인 탭에서 승인·거절할 수 있어요.",
      link_url: `/crew?crewId=${encodeURIComponent(input.crewId)}&tab=approvals#approvals`,
    }));
    const { error } = await db.from("crew_notifications").insert(rows);
    if (error) {
      console.warn("[social] notifyCrewJoinRequest insert", error.message);
      return 0;
    }
    return rows.length;
  } catch (error) {
    console.warn("[social] notifyCrewJoinRequest", error instanceof Error ? error.message : error);
    return 0;
  }
}
