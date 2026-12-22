import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { LoungeDetail } from "@/components/lounge-detail";
import { getSession, isPendingCrewMember, isPlatformAdmin } from "@/lib/auth";
import { getLoungePostDetail } from "@/lib/lounge-data";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "광장 글" };

export default async function LoungePostPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/lounge/${postId}`)}`);
  if (isPendingCrewMember(session)) redirect("/home");
  const detail = await getLoungePostDetail(postId, session.member.id);
  if (!detail) notFound();

  // 전용 상세 페이지 조회수 증가
  const nextViewCount = detail.post.view_count + 1;
  const db = getDb();
  await db.from("crew_lounge_posts").update({ view_count: nextViewCount }).eq("id", postId);
  detail.post.view_count = nextViewCount;

  return (
    <LoungeDetail
      post={detail.post}
      author={detail.author}
      comments={detail.comments}
      likeCount={detail.likeCount}
      likedByMe={Boolean(session && detail.likedMemberIds.includes(session.member.id))}
      viewer={{
        memberId: session?.member.id ?? null,
        isPlatformAdmin: Boolean(session && isPlatformAdmin(session.member)),
      }}
    />
  );
}
