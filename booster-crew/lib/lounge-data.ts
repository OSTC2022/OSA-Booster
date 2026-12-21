import { getDb } from "@/lib/supabase";

export type LoungeAuthor = {
  id: string | null;
  name: string;
  crewName: string | null;
  crewColor: string | null;
};

export type LoungePostSummary = {
  id: string;
  author_id: string | null;
  category: "joint_run" | "race" | "tips" | "gear" | "free";
  title: string;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
  author: LoungeAuthor;
  commentCount: number;
  likeCount: number;
};

async function getAuthorLookup(): Promise<(authorId: string | null) => LoungeAuthor> {
  const db = getDb();
  const [{ data: membersData }, { data: crewsData }] = await Promise.all([
    db.from("crew_members").select("id, name, crew_id, crew_role").order("created_at", { ascending: true }),
    db.from("crews").select("id, name, color"),
  ]);
  const crewById = new Map(
    ((crewsData as { id: string; name: string; color: string }[]) ?? []).map((c) => [c.id, c]),
  );
  const memberById = new Map(
    (
      (membersData as { id: string; name: string; crew_id: string }[]) ?? []
    ).map((m) => [m.id, m]),
  );
  return (authorId: string | null) => {
    if (!authorId) return { id: null, name: "크루원", crewName: null, crewColor: null };
    const m = memberById.get(authorId);
    if (!m) return { id: authorId, name: "크루원", crewName: null, crewColor: null };
    const c = crewById.get(m.crew_id);
    return { id: m.id, name: m.name, crewName: c?.name ?? null, crewColor: c?.color ?? null };
  };
}

export async function getLoungePosts(input: {
  category?: string | null;
  q?: string | null;
}): Promise<LoungePostSummary[]> {
  const db = getDb();
  const { data: postsData } = await db
    .from("crew_lounge_posts")
    .select("*")
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false });
  const posts = (postsData as Omit<LoungePostSummary, "author" | "commentCount" | "likeCount">[]) ?? [];
  const ids = posts.map((p) => p.id);
  const [{ data: commentsData }, { data: likesData }] = ids.length
    ? await Promise.all([
        db.from("crew_lounge_comments").select("post_id").in("post_id", ids),
        db.from("crew_lounge_likes").select("post_id").in("post_id", ids),
      ])
    : [{ data: [] }, { data: [] }];
  const commentCount = new Map<string, number>();
  for (const r of (commentsData as { post_id: string }[]) ?? []) {
    commentCount.set(r.post_id, (commentCount.get(r.post_id) ?? 0) + 1);
  }
  const likeCount = new Map<string, number>();
  for (const r of (likesData as { post_id: string }[]) ?? []) {
    likeCount.set(r.post_id, (likeCount.get(r.post_id) ?? 0) + 1);
  }
  const authorOf = await getAuthorLookup();

  let list: LoungePostSummary[] = posts.map((p) => ({
    ...p,
    author: authorOf(p.author_id),
    commentCount: commentCount.get(p.id) ?? 0,
    likeCount: likeCount.get(p.id) ?? 0,
  }));

  if (input.category) list = list.filter((p) => p.category === input.category);
  const q = (input.q ?? "").trim().toLowerCase();
  if (q) {
    list = list.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.author.name.toLowerCase().includes(q) ||
        (p.author.crewName ?? "").toLowerCase().includes(q),
    );
  }
  return list;
}

export async function getLoungePostDetail(postId: string): Promise<{
  post: { id: string; author_id: string | null; category: "joint_run" | "race" | "tips" | "gear" | "free"; title: string; content: string; pinned: boolean; created_at: string; updated_at: string };
  author: LoungeAuthor;
  comments: { id: string; authorId: string | null; authorName: string; authorCrewName: string | null; authorCrewColor: string | null; content: string; createdAt: string }[];
  likeCount: number;
  likedMemberIds: string[];
} | null> {
  const db = getDb();
  const { data: postData } = await db.from("crew_lounge_posts").select("*").eq("id", postId).maybeSingle();
  if (!postData) return null;
  const post = postData as {
    id: string;
    author_id: string | null;
    category: "joint_run" | "race" | "tips" | "gear" | "free";
    title: string;
    content: string;
    pinned: boolean;
    created_at: string;
    updated_at: string;
  };
  const [{ data: commentsData }, { data: likesData }] = await Promise.all([
    db.from("crew_lounge_comments").select("*").eq("post_id", postId).order("created_at", { ascending: true }),
    db.from("crew_lounge_likes").select("member_id").eq("post_id", postId),
  ]);
  const authorOf = await getAuthorLookup();
  const comments = (
    (commentsData as { id: string; author_id: string | null; content: string; created_at: string }[]) ?? []
  ).map((c) => {
    const a = authorOf(c.author_id);
    return {
      id: c.id,
      authorId: c.author_id,
      authorName: a.name,
      authorCrewName: a.crewName,
      authorCrewColor: a.crewColor,
      content: c.content,
      createdAt: c.created_at,
    };
  });
  const likedMemberIds = ((likesData as { member_id: string }[]) ?? []).map((l) => l.member_id);
  return {
    post,
    author: authorOf(post.author_id),
    comments,
    likeCount: likedMemberIds.length,
    likedMemberIds,
  };
}
