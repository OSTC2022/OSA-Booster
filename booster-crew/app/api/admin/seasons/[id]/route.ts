import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { getSeasonById, syncSeasonStates } from "@/lib/data";
import { parseSeasonDateTimeInput, seasonDateColumns } from "@/lib/season";
import { getDb } from "@/lib/supabase";
import type { CrewSeasonRow } from "@/lib/types";

export const dynamic = "force-dynamic";

type SeasonStatus = "scheduled" | "active" | "ended";
const STATUSES: SeasonStatus[] = ["scheduled", "active", "ended"];

function revalidateSeasonPaths() {
  revalidatePath("/");
  revalidatePath("/board");
  revalidatePath("/admin");
  revalidatePath("/ranking");
  revalidatePath("/hall");
}

/**
 * 있던 대항전(시즌) 수정 — 플랫폼 관리자 전용
 *  · PATCH /api/admin/seasons/[id]  { name, startsAt, endsAt, status: "active" | "ended" }
 *  · 시즌명 · 시작/종료 일시(KST "YYYY-MM-DDTHH:mm" 또는 ISO) · 상태를 수정한다.
 *    status=ended → is_active=false, ended_at 기록(집계 중지) / status=active → is_active=true, ended_at 해제
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 시즌을 수정할 수 있습니다.", 403);
  }

  const { id } = await params;
  const existing = (await getSeasonById(id)) as CrewSeasonRow | null;
  if (!existing) return jsonError("시즌을 찾을 수 없습니다.", 404);

  const body = await readJsonBody(request);
  const now = new Date();
  const nowIso = now.toISOString();

  const name = str(body.name).trim();
  if (name.length < 2) return jsonError("시즌 이름을 입력해 주세요.");

  const startInput =
    str(body.startsAt) ||
    (str(body.startDate) ? `${str(body.startDate)}T00:00` : "") ||
    existing.starts_at ||
    `${existing.start_date}T00:00`;
  const endInput =
    str(body.endsAt) ||
    (str(body.endDate) ? `${str(body.endDate)}T23:59` : "") ||
    existing.ends_at ||
    `${existing.end_date}T23:59`;
  const startsAt = parseSeasonDateTimeInput(startInput);
  const endsAt = parseSeasonDateTimeInput(endInput);
  if (!startsAt || !endsAt || Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    return jsonError("시작·종료 일시를 정확히 입력해 주세요.");
  }
  if (endsAt.getTime() <= startsAt.getTime()) {
    return jsonError("종료 일시는 시작 일시보다 뒤여야 합니다.");
  }

  const statusInput = str(body.status);
  if (statusInput && !STATUSES.includes(statusInput as SeasonStatus)) {
    return jsonError("상태 값이 올바르지 않습니다.");
  }
  const status = (statusInput || existing.status || "ended") as SeasonStatus;

  const { startDate, endDate } = seasonDateColumns(startsAt, endsAt);
  const updateRow: Record<string, unknown> = {
    name,
    start_date: startDate,
    end_date: endDate,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    status,
    is_active: status !== "ended",
    updated_at: nowIso,
  };
  if (status === "active") {
    updateRow.ended_at = null;
    if (!existing.activated_at) updateRow.activated_at = nowIso;
  } else if (status === "ended") {
    if (!existing.ended_at) updateRow.ended_at = nowIso;
  }

  const db = getDb();
  const { error } = await db.from("crew_seasons").update(updateRow).eq("id", id);
  if (error) return jsonError(error.message, 500);

  await syncSeasonStates(true);
  revalidateSeasonPaths();
  return jsonOk({
    seasonId: id,
    name,
    status,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
  });
}

/**
 * 있던 대항전(시즌) 삭제 — 플랫폼 관리자 전용
 *  · DELETE /api/admin/seasons/[id]
 *  · 참전 기록(crew_season_entries)·순위 조정(crew_battle_adjustments)은 FK CASCADE,
 *    마일리지 기록의 season_id 는 SET NULL 로 정리된다.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 시즌을 삭제할 수 있습니다.", 403);
  }

  const { id } = await params;
  const existing = (await getSeasonById(id)) as CrewSeasonRow | null;
  if (!existing) return jsonError("시즌을 찾을 수 없습니다.", 404);

  const db = getDb();
  const { error } = await db.from("crew_seasons").delete().eq("id", id);
  if (error) return jsonError(error.message, 500);

  await syncSeasonStates(true).catch(() => {});
  revalidateSeasonPaths();
  return jsonOk({ deleted: true, seasonId: id, seasonName: existing.name });
}
