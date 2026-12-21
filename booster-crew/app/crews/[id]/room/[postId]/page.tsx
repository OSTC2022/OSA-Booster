import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PostDetail } from "@/components/post-detail";
import { getSession, isCrewAdmin } from "@/lib/auth";
import { getCrewPostDetail } from "@/lib/room-data";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "크루방 글" };

export default async function RoomPostPage({
  params,
}: {
  params: Promise<{ id: string; postId: string }>;
}) {
  const { id, postId } = await params;
  const db = getDb();
  const { data: crewData } = await db.from("crews").select("*").eq("id", id).maybeSingle();
  if (!crewData) notFound();
  const crew = crewData as CrewRow;

  const detail = await getCrewPostDetail(postId);
  if (!detail || detail.post.crew_id !== crew.id) notFound();

  const session = await getSession();
  const viewer = session
    ? {
        memberId: session.member.id,
        name: session.member.name,
        isMember: session.member.crew_id === crew.id,
        isCrewAdmin: session.member.crew_id === crew.id && isCrewAdmin(session.member),
      }
    : { memberId: null, name: null, isMember: false, isCrewAdmin: false };

  return (
    <PostDetail
      crew={{ id: crew.id, name: crew.name, color: crew.color }}
      post={detail.post}
      author={detail.author}
      comments={detail.comments}
      likeCount={detail.likeCount}
      likedByMe={Boolean(viewer.memberId && detail.likedMemberIds.includes(viewer.memberId))}
      rsvps={detail.rsvps}
      viewer={viewer}
    />
  );
}
