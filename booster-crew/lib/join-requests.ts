import { getDb } from "@/lib/supabase";
import type { CrewMemberRow, CrewRow } from "@/lib/types";

export type PendingJoinItem = {
  kind: "member" | "application";
  id: string;
  name: string;
  phone: string | null;
  username: string | null;
  createdAt: string;
  pb5k: string | null;
  pb10k: string | null;
  pbHalf: string | null;
  pbFull: string | null;
  message: string | null;
  fromCrewName: string | null;
};

export type MyJoinApplicationItem = {
  kind: "member" | "application";
  id: string;
  crewId: string;
  crewName: string;
  crewColor: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  message: string | null;
};

function shorten(pb: string | null | undefined): string | null {
  const v = (pb ?? "").trim();
  return v || null;
}

/** 크루장·운영진용 — 해당 크루로 들어온 가입 신청(대기 중) 목록 */
export async function getPendingJoinRequests(crewId: string): Promise<PendingJoinItem[]> {
  try {
    const db = getDb();
    const [{ data: pendingMembers }, { data: apps }] = await Promise.all([
      db
        .from("crew_members")
        .select("id, name, phone, username, created_at, pb_5k, pb_10k, pb_half, pb_full")
        .eq("crew_id", crewId)
        .eq("join_status", "pending")
        .order("created_at", { ascending: true }),
      db
        .from("crew_join_applications")
        .select("id, member_id, message, created_at")
        .eq("crew_id", crewId)
        .eq("status", "pending")
        .order("created_at", { ascending: true }),
    ]);

    const items: PendingJoinItem[] = [];
    for (const m of (pendingMembers as {
      id: string;
      name: string;
      phone: string | null;
      username: string | null;
      created_at: string;
      pb_5k: string | null;
      pb_10k: string | null;
      pb_half: string | null;
      pb_full: string | null;
    }[]) ?? []) {
      items.push({
        kind: "member",
        id: m.id,
        name: m.name,
        phone: m.phone ?? null,
        username: m.username ?? null,
        createdAt: m.created_at,
        pb5k: shorten(m.pb_5k),
        pb10k: shorten(m.pb_10k),
        pbHalf: shorten(m.pb_half),
        pbFull: shorten(m.pb_full),
        message: null,
        fromCrewName: null,
      });
    }

    const appRows = (apps as { id: string; member_id: string; message: string | null; created_at: string }[]) ?? [];
    if (appRows.length > 0) {
      const memberIds = [...new Set(appRows.map((a) => a.member_id))];
      const { data: members } = await db
        .from("crew_members")
        .select("id, name, phone, username, crew_id, pb_5k, pb_10k, pb_half, pb_full")
        .in("id", memberIds);
      const memById = new Map(
        ((members as {
          id: string;
          name: string;
          phone: string | null;
          username: string | null;
          crew_id: string;
          pb_5k: string | null;
          pb_10k: string | null;
          pb_half: string | null;
          pb_full: string | null;
        }[]) ?? []).map((m) => [m.id, m]),
      );
      const oldCrewIds = [...new Set([...memById.values()].map((m) => m.crew_id))];
      const { data: oldCrews } = oldCrewIds.length
        ? await db.from("crews").select("id, name").in("id", oldCrewIds)
        : { data: [] };
      const crewNameById = new Map(((oldCrews as { id: string; name: string }[]) ?? []).map((c) => [c.id, c.name]));
      for (const a of appRows) {
        const m = memById.get(a.member_id);
        if (!m) continue;
        items.push({
          kind: "application",
          id: a.id,
          name: m.name,
          phone: m.phone ?? null,
          username: m.username ?? null,
          createdAt: a.created_at,
          pb5k: shorten(m.pb_5k),
          pb10k: shorten(m.pb_10k),
          pbHalf: shorten(m.pb_half),
          pbFull: shorten(m.pb_full),
          message: a.message,
          fromCrewName: crewNameById.get(m.crew_id) ?? null,
        });
      }
    }
    items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return items;
  } catch (error) {
    console.error("[join-requests] getPendingJoinRequests", error instanceof Error ? error.message : error);
    return [];
  }
}

/** 해당 크루로 대기 중인 가입 신청 수 (크루방 상단 알림 배지용) */
export async function getPendingJoinRequestCount(crewId: string): Promise<number> {
  try {
    const db = getDb();
    const [{ count: memberCount }, { count: appCount }] = await Promise.all([
      db.from("crew_members").select("id", { count: "exact", head: true }).eq("crew_id", crewId).eq("join_status", "pending"),
      db
        .from("crew_join_applications")
        .select("id", { count: "exact", head: true })
        .eq("crew_id", crewId)
        .eq("status", "pending"),
    ]);
    return (memberCount ?? 0) + (appCount ?? 0);
  } catch {
    return 0;
  }
}

/** 내가 가입 신청한 크루 목록 — 내 가입 대기/거절 상태 + 다른 크루에 낸 신청 기록 */
export async function getMyJoinApplications(
  member: CrewMemberRow,
  crew: CrewRow | null,
): Promise<{ applications: MyJoinApplicationItem[]; memberJoinStatus: "pending" | "approved" | "rejected" }> {
  const applications: MyJoinApplicationItem[] = [];
  const status = (member.join_status ?? "approved") as "pending" | "approved" | "rejected";
  if (status !== "approved" && crew) {
    applications.push({
      kind: "member",
      id: member.id,
      crewId: crew.id,
      crewName: crew.name,
      crewColor: crew.color,
      status,
      createdAt: member.created_at,
      message: null,
    });
  }
  try {
    const db = getDb();
    const { data: apps } = await db
      .from("crew_join_applications")
      .select("id, crew_id, status, created_at, message")
      .eq("member_id", member.id)
      .order("created_at", { ascending: false });
    const rows = (apps as { id: string; crew_id: string; status: "pending" | "approved" | "rejected"; created_at: string; message: string | null }[]) ?? [];
    const crewIds = [...new Set(rows.map((r) => r.crew_id))];
    const { data: crews } = crewIds.length
      ? await db.from("crews").select("id, name, color").in("id", crewIds)
      : { data: [] };
    const crewById = new Map(((crews as { id: string; name: string; color: string }[]) ?? []).map((c) => [c.id, c]));
    for (const r of rows) {
      const c = crewById.get(r.crew_id);
      if (!c) continue;
      applications.push({
        kind: "application",
        id: r.id,
        crewId: r.crew_id,
        crewName: c.name,
        crewColor: c.color,
        status: r.status,
        createdAt: r.created_at,
        message: r.message,
      });
    }
  } catch (error) {
    console.error("[join-requests] getMyJoinApplications", error instanceof Error ? error.message : error);
  }
  applications.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { applications, memberJoinStatus: status };
}
