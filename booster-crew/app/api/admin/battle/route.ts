import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, num, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { getDb } from "@/lib/supabase";
import type { CrewSeasonRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * 크루 대항전 운영자 설정 (플랫폼 관리자 전용)
 *  · action=hide   { seasonId, crewId, hidden }        — 참전/0km 크루 순위 제외(숨김)·복구
 *  · action=rank   { seasonId, crewId, rankOverride }  — 순위 조정(null 이면 자동)
 *  · action=prize  { seasonId, badge, title, body }    — 시즌 경품·보상 배너 문구
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 대항전 설정을 바꿀 수 있습니다.", 403);
  }

  const body = await readJsonBody(request);
  const action = str(body.action);
  const seasonId = str(body.seasonId);
  if (!seasonId) return jsonError("시즌을 찾을 수 없습니다.");
  const db = getDb();
  const { data: seasonData } = await db.from("crew_seasons").select("*").eq("id", seasonId).maybeSingle();
  const season = seasonData as CrewSeasonRow | null;
  if (!season) return jsonError("시즌을 찾을 수 없습니다.", 404);
  const nowIso = new Date().toISOString();

  if (action === "prize") {
    const badge = str(body.badge).slice(0, 24);
    const title = str(body.title).slice(0, 80);
    const bodyText = str(body.body).slice(0, 600);
    const { error } = await db
      .from("crew_seasons")
      .update({
        prize_badge: badge || null,
        prize_title: title || null,
        prize_body: bodyText || null,
        updated_at: nowIso,
      })
      .eq("id", seasonId);
    if (error) return jsonError(error.message, 500);
    revalidatePath("/board");
    revalidatePath("/admin");
    return jsonOk({ prize: { badge, title, body: bodyText } });
  }

  const crewId = str(body.crewId);
  if (!crewId) return jsonError("크루를 선택해 주세요.");
  const { data: crewData } = await db.from("crews").select("id, name").eq("id", crewId).maybeSingle();
  if (!crewData) return jsonError("크루를 찾을 수 없습니다.", 404);

  if (action === "hide") {
    const hidden = body.hidden === true;
    const { error } = await db.from("crew_battle_adjustments").upsert(
      {
        season_id: seasonId,
        crew_id: crewId,
        hidden,
        updated_by: auth.session.member.id,
        updated_at: nowIso,
      },
      { onConflict: "season_id,crew_id" },
    );
    if (error) return jsonError(error.message, 500);
    revalidatePath("/board");
    revalidatePath("/admin");
    return jsonOk({ crewId, hidden });
  }

  if (action === "rank") {
    const raw = body.rankOverride;
    let rankOverride: number | null = null;
    if (raw !== null && raw !== "" && raw !== undefined) {
      const n = num(raw);
      if (n === null || !Number.isInteger(n) || n < 1 || n > 50) {
        return jsonError("순위는 1~50 사이의 정수로 입력해 주세요.");
      }
      rankOverride = n;
    }
    const { error } = await db.from("crew_battle_adjustments").upsert(
      {
        season_id: seasonId,
        crew_id: crewId,
        rank_override: rankOverride,
        updated_by: auth.session.member.id,
        updated_at: nowIso,
      },
      { onConflict: "season_id,crew_id" },
    );
    if (error) return jsonError(error.message, 500);
    revalidatePath("/board");
    revalidatePath("/admin");
    return jsonOk({ crewId, rankOverride });
  }

  return jsonError("알 수 없는 요청입니다.");
}
