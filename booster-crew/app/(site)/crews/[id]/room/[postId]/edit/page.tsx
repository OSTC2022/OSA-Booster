import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { PostForm } from "@/components/post-form";
import { getSession, isCrewAdmin } from "@/lib/auth";
import { getCrewPostDetail } from "@/lib/room-data";
import { isoToKstLocalInput } from "@/lib/room";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "글 수정" };

export default async function RoomPostEditPage({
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
  const post = detail.post;

  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/crews/${crew.id}/room/${postId}/edit`)}`);
  const canEdit =
    session.member.crew_id === crew.id && (post.author_id === session.member.id || isCrewAdmin(session.member));
  if (!canEdit) {
    return (
      <div className="panel mx-auto max-w-lg p-8 text-center">
        <h1 className="text-lg font-extrabold text-slate-900">수정 권한이 없습니다</h1>
        <p className="mt-2 text-[13px] text-slate-500">작성자 본인 또는 크루 운영진만 수정할 수 있습니다.</p>
        <Link href={`/crews/${crew.id}/room/${post.id}`} className="btn-primary mt-5">
          글로 돌아가기
        </Link>
      </div>
    );
  }

  return (
    <PostForm
      mode="edit"
      crewId={crew.id}
      crewName={crew.name}
      crewColor={crew.color}
      postId={post.id}
      canNotice={session.member.crew_id === crew.id && isCrewAdmin(session.member)}
      initial={{
        category: post.category,
        title: post.title,
        content: post.content,
        pinned: post.pinned,
        meetupAt: isoToKstLocalInput(post.meetup_at),
        meetupPlace: post.meetup_place ?? "",
        meetupPace: post.meetup_pace ?? "",
        meetupCapacity: post.meetup_capacity ? String(post.meetup_capacity) : "",
        courseKm: post.course_km ? String(post.course_km) : "",
      }}
    />
  );
}
