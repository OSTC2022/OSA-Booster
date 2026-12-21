import { getDb } from "@/lib/supabase";

/** 해당 범위의 다음 상단 고정 순서 (기존 고정 글 최대 pin_order + 1) */
export async function nextPinOrder(scope: { crewId?: string | null }): Promise<number> {
  const db = getDb();
  let query = db.from("crew_posts").select("pin_order").eq("pinned", true);
  if (scope.crewId) query = query.eq("crew_id", scope.crewId);
  const { data } = await query.order("pin_order", { ascending: false }).limit(1).maybeSingle();
  const max = Number((data as { pin_order?: number | null } | null)?.pin_order ?? 0);
  return (Number.isFinite(max) ? max : 0) + 1;
}

export async function nextLoungePinOrder(): Promise<number> {
  const db = getDb();
  const { data } = await db
    .from("crew_lounge_posts")
    .select("pin_order")
    .eq("pinned", true)
    .order("pin_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const max = Number((data as { pin_order?: number | null } | null)?.pin_order ?? 0);
  return (Number.isFinite(max) ? max : 0) + 1;
}

type PinnedRow = { id: string; pin_order?: number | null; created_at?: string | null };

export function sortPinnedRows<T extends PinnedRow>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const ao = Number(a.pin_order ?? 0);
    const bo = Number(b.pin_order ?? 0);
    if (ao !== bo) return ao - bo;
    return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime();
  });
}

/**
 * 고정 글 순서 ▲/▼ 이동 — 현재 순서에서 인접한 글과 자리를 바꾸고
 * 1..N 순번을 다시 매긴다. 반환: 새 순서의 post id 배열.
 */
export async function movePinnedPost(input: {
  table: "crew_posts" | "crew_lounge_posts";
  crewId?: string | null;
  postId: string;
  direction: "up" | "down";
}): Promise<{ ok: true; order: string[] } | { ok: false; error: string }> {
  const db = getDb();
  let query = db.from(input.table).select("id, pin_order, created_at").eq("pinned", true);
  if (input.table === "crew_posts" && input.crewId) query = query.eq("crew_id", input.crewId);
  const { data, error } = await query;
  if (error) return { ok: false, error: "고정 글 목록을 불러오지 못했습니다." };

  const rows = sortPinnedRows((data as PinnedRow[]) ?? []);
  const index = rows.findIndex((r) => r.id === input.postId);
  if (index < 0) return { ok: false, error: "고정된 글을 찾을 수 없습니다." };

  const target = input.direction === "up" ? index - 1 : index + 1;
  if (target >= 0 && target < rows.length) {
    const [moved] = rows.splice(index, 1);
    rows.splice(target, 0, moved);
  }

  const now = new Date().toISOString();
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const nextOrder = i + 1;
    if (Number(row.pin_order ?? 0) === nextOrder) continue;
    const { error: updateError } = await db
      .from(input.table)
      .update({ pin_order: nextOrder, ...(input.table === "crew_posts" ? { updated_at: now } : {}) })
      .eq("id", row.id);
    if (updateError) return { ok: false, error: "고정 순서를 저장하지 못했습니다." };
    row.pin_order = nextOrder;
  }
  return { ok: true, order: rows.map((r) => r.id) };
}
