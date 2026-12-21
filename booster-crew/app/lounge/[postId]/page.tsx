import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LoungeDetail } from "@/components/lounge-detail";
import { getSession, isPlatformAdmin } from "@/lib/auth";
import { getLoungePostDetail } from "@/lib/lounge-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "광장 글" };

export default async function LoungePostPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  const detail = await getLoungePostDetail(postId);
  if (!detail) notFound();
  const session = await getSession();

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
