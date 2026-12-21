import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { LoungeForm } from "@/components/lounge-form";
import { getSession, isPendingCrewMember, isPlatformAdmin } from "@/lib/auth";
import { getLoungePostDetail } from "@/lib/lounge-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "광장 글 수정" };

export default async function LoungeEditPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/lounge/${postId}/edit`)}`);
  if (isPendingCrewMember(session)) redirect("/home");

  const detail = await getLoungePostDetail(postId);
  if (!detail) notFound();
  const admin = isPlatformAdmin(session.member);
  if (detail.post.author_id !== session.member.id && !admin) notFound();

  return (
    <LoungeForm
      mode="edit"
      postId={postId}
      canPin={admin}
      initial={{
        category: detail.post.category,
        title: detail.post.title,
        content: detail.post.content,
        pinned: detail.post.pinned,
        images: detail.post.images,
      }}
    />
  );
}
