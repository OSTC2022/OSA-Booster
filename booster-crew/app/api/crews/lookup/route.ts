import type { NextRequest } from "next/server";

import { jsonError, jsonOk } from "@/lib/api";
import { getDb } from "@/lib/supabase";
import type { CrewRow, CrewTeamRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/** 크루 코드로 크루 정보 + 팀 목록 조회 (입장 화면 미리보기용) */
export async function GET(request: NextRequest) {
  const code = (request.nextUrl.searchParams.get("code") ?? "").trim().toUpperCase();
  if (!code) return jsonError("크루 코드를 입력해 주세요.");

  const db = getDb();
  const { data: crew } = await db.from("crews").select("*").eq("invite_code", code).maybeSingle();
  if (!crew) return jsonError("크루 코드에 해당하는 크루가 없습니다.", 404);
  const row = crew as CrewRow;

  const { data: teams } = await db
    .from("crew_teams")
    .select("id, name, color, sort_order")
    .eq("crew_id", row.id)
    .order("sort_order", { ascending: true });

  return jsonOk({
    crew: {
      id: row.id,
      name: row.name,
      tagline: row.tagline,
      color: row.color,
      acceptingMembers: row.is_recruiting !== false,
    },
    teams: ((teams as CrewTeamRow[]) ?? []).map((t) => ({ id: t.id, name: t.name, color: t.color })),
  });
}
