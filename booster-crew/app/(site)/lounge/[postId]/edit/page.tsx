import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { LoungeForm } from "@/components/lounge-form";
import { getSession, isPlatformAdmin } from "@/lib/auth";
import { getLoungePostDetail } from "@/lib/lounge-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "광장 글 수정" };

export default async function LoungePostEditPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  const detail = await getLoungePostDetail(postId);
  if (!detail) notFound();
  const post = detail.post;

  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/lounge/${postId}/edit`)}`);
  const admin = isPlatformAdmin(session.member);
  if (post.author_id !== session.member.id && !admin) {
    return (
      <div className="panel mx-auto max-w-lg p-8 text-center">
        <h1 className="text-lg font-extrabold text-slate-900">수정 권한이 없습니다</h1>
        <p className="mt-2 text-[13px] text-slate-500">작성자 본인 또는 플랫폼 관리자만 수정할 수 있습니다.</p>
        <Link href={`/lounge/${post.id}`} className="btn-primary mt-5">
          글로 돌아가기
        </Link>
      </div>
    );
  }

  return (
    <LoungeForm
      mode="edit"
      postId={post.id}
      canPin={admin}
      initial={{
        category: post.category,
        title: post.title,
        content: post.content,
        pinned: post.pinned,
      }}
    />
  );
}
