import type { SupabaseClient } from "@supabase/supabase-js";

import {
  computeShoeLoggedKm,
  isMissingShoeSchema,
  sortMemberShoeViews,
  toMemberShoeView,
  type MemberShoeRow,
  type ShoeBoard,
  type ShoeInputValue,
} from "@/lib/member-shoes";

/**
 * 크루원 「👟 내 신발장」 — 서버 전용 데이터 접근 (service role · 본인 회원만)
 *  · crew_* 테이블은 RLS 전면 차단이라 서버 코드에서만 접근한다.
 *  · 모든 함수는 memberId 로 스코프를 고정한다(다른 회원 신발·기록 접근 불가).
 */

export type ShoeBoardResult =
  | { ok: true; board: ShoeBoard }
  | { ok: false; error: string };

export type { ShoeBoard };

export const EMPTY_SHOE_BOARD: ShoeBoard = { tableReady: false, shoes: [] };

const SHOE_COLUMNS =
  "id, member_id, catalog_id, brand, model, nickname, category, weight_g, drop_mm, stack_heel_mm, stack_forefoot_mm, plate, foam, initial_km, target_km, is_default, status, purchased_at, notes, created_at, updated_at";

function friendlyDbError(error: { message?: string } | null | undefined): string {
  const msg = error?.message ?? "";
  if (msg.includes("crew_member_shoes") || msg.includes("shoe_id")) {
    return "신발장 데이터베이스가 아직 준비되지 않았습니다. (supabase/059_member_shoes.sql)";
  }
  return msg || "저장하지 못했습니다.";
}

/** 회원 1명의 신발장(신발 + 누적 거리·게이지) 조회 */
export async function loadShoeBoard(db: SupabaseClient, memberId: string): Promise<ShoeBoard> {
  if (!memberId) return { tableReady: false, shoes: [] };
  try {
    const { data: shoeRows, error: shoeError } = await db
      .from("crew_member_shoes")
      .select(SHOE_COLUMNS)
      .eq("member_id", memberId)
      .order("created_at", { ascending: false });

    if (shoeError) {
      if (isMissingShoeSchema(shoeError)) return { tableReady: false, shoes: [] };
      console.error("[member-shoes] loadShoeBoard.shoes", shoeError.message);
      return { tableReady: false, shoes: [] };
    }

    const rows = (shoeRows as MemberShoeRow[] | null) ?? [];

    const { data: logRows, error: logError } = await db
      .from("crew_mileage_logs")
      .select("shoe_id, distance_km")
      .eq("member_id", memberId)
      .not("shoe_id", "is", null);

    if (logError) {
      if (isMissingShoeSchema(logError)) return { tableReady: false, shoes: [] };
      console.error("[member-shoes] loadShoeBoard.logs", logError.message);
      return { tableReady: true, shoes: sortMemberShoeViews(rows.map((row) => toMemberShoeView(row, 0))) };
    }

    const loggedByShoe = computeShoeLoggedKm(
      ((logRows as { shoe_id?: string | null; distance_km?: number | string | null }[] | null) ?? []),
    );
    const views = rows.map((row) => toMemberShoeView(row, loggedByShoe.get(String(row.id)) ?? 0));
    return { tableReady: true, shoes: sortMemberShoeViews(views) };
  } catch (error) {
    console.error("[member-shoes] loadShoeBoard failed", error);
    return { tableReady: false, shoes: [] };
  }
}

async function getOwnedShoe(
  db: SupabaseClient,
  memberId: string,
  shoeId: string,
): Promise<{ row: MemberShoeRow | null; error: string | null }> {
  const { data, error } = await db
    .from("crew_member_shoes")
    .select(SHOE_COLUMNS)
    .eq("id", shoeId)
    .eq("member_id", memberId)
    .maybeSingle();
  if (error) {
    if (isMissingShoeSchema(error)) return { row: null, error: friendlyDbError(error) };
    return { row: null, error: error.message };
  }
  if (!data) return { row: null, error: "신발을 찾을 수 없습니다." };
  return { row: data as MemberShoeRow, error: null };
}

/** 활성 신발 중 기본 신발이 없으면 가장 최근 활성 신발을 기본으로 올린다 */
async function ensureDefaultShoe(db: SupabaseClient, memberId: string, exceptId?: string): Promise<{ error: string | null }> {
  const { data: active, error } = await db
    .from("crew_member_shoes")
    .select("id, is_default, created_at")
    .eq("member_id", memberId)
    .eq("status", "active")
    .order("created_at", { ascending: false });
  if (error) return { error: friendlyDbError(error) };
  const list = (active as { id: string; is_default: boolean; created_at: string }[] | null) ?? [];
  if (list.length === 0) return { error: null };
  if (list.some((s) => s.is_default)) return { error: null };
  let pick = list.find((s) => s.id !== exceptId) ?? list[0];
  if (!pick) return { error: null };
  if (exceptId && pick.id === exceptId && list.length > 1) {
    pick = list.find((s) => s.id !== exceptId) ?? pick;
  }
  const { error: upErr } = await db
    .from("crew_member_shoes")
    .update({ is_default: true })
    .eq("id", pick.id)
    .eq("member_id", memberId);
  if (upErr) return { error: friendlyDbError(upErr) };
  return { error: null };
}

async function clearOtherDefaults(db: SupabaseClient, memberId: string, keepId?: string): Promise<{ error: string | null }> {
  let query = db
    .from("crew_member_shoes")
    .update({ is_default: false })
    .eq("member_id", memberId)
    .eq("is_default", true);
  if (keepId) query = query.neq("id", keepId);
  const { error } = await query;
  if (error) return { error: friendlyDbError(error) };
  return { error: null };
}

/** 신발 추가 */
export async function createMemberShoe(
  db: SupabaseClient,
  memberId: string,
  value: ShoeInputValue,
): Promise<ShoeBoardResult> {
  const before = await loadShoeBoard(db, memberId);
  if (!before.tableReady) {
    return { ok: false, error: "신발장 데이터베이스가 아직 준비되지 않았습니다. (supabase/059_member_shoes.sql)" };
  }
  const hasActiveDefault = before.shoes.some((s) => s.status === "active" && s.isDefault);
  const makeDefault = Boolean(value.isDefault) || !hasActiveDefault;

  if (makeDefault) {
    const cleared = await clearOtherDefaults(db, memberId);
    if (cleared.error) return { ok: false, error: cleared.error };
  }

  const { data, error } = await db
    .from("crew_member_shoes")
    .insert({
      member_id: memberId,
      catalog_id: value.catalogId,
      brand: value.brand,
      model: value.model,
      nickname: value.nickname,
      category: value.category,
      weight_g: value.weightG,
      drop_mm: value.dropMm,
      stack_heel_mm: value.stackHeelMm,
      stack_forefoot_mm: value.stackForefootMm,
      plate: value.plate,
      foam: value.foam,
      initial_km: value.initialKm,
      target_km: value.targetKm,
      is_default: makeDefault,
      status: "active",
      purchased_at: value.purchasedAt,
      notes: value.notes,
    })
    .select("id")
    .maybeSingle();

  if (error || !data) return { ok: false, error: friendlyDbError(error) };

  return { ok: true, board: await loadShoeBoard(db, memberId) };
}

/** 신발 수정 (이름·별칭·카테고리·스펙·기존 거리·적정 수명) */
export async function updateMemberShoe(
  db: SupabaseClient,
  memberId: string,
  shoeId: string,
  value: ShoeInputValue,
): Promise<ShoeBoardResult> {
  const owned = await getOwnedShoe(db, memberId, shoeId);
  if (!owned.row) return { ok: false, error: owned.error ?? "신발을 찾을 수 없습니다." };

  const patch: Record<string, unknown> = {
    catalog_id: value.catalogId,
    brand: value.brand,
    model: value.model,
    nickname: value.nickname,
    category: value.category,
    weight_g: value.weightG,
    drop_mm: value.dropMm,
    stack_heel_mm: value.stackHeelMm,
    stack_forefoot_mm: value.stackForefootMm,
    plate: value.plate,
    foam: value.foam,
    initial_km: value.initialKm,
    target_km: value.targetKm,
    purchased_at: value.purchasedAt,
    notes: value.notes,
  };
  if (value.isDefault === true && owned.row.status !== "retired") {
    const cleared = await clearOtherDefaults(db, memberId, shoeId);
    if (cleared.error) return { ok: false, error: cleared.error };
    patch.is_default = true;
    patch.status = "active";
  }

  const { error } = await db
    .from("crew_member_shoes")
    .update(patch)
    .eq("id", shoeId)
    .eq("member_id", memberId);
  if (error) return { ok: false, error: friendlyDbError(error) };

  return { ok: true, board: await loadShoeBoard(db, memberId) };
}

/** 기본 신발 변경 (은퇴한 신발은 불가) */
export async function setDefaultMemberShoe(
  db: SupabaseClient,
  memberId: string,
  shoeId: string,
): Promise<ShoeBoardResult> {
  const owned = await getOwnedShoe(db, memberId, shoeId);
  if (!owned.row) return { ok: false, error: owned.error ?? "신발을 찾을 수 없습니다." };
  if (owned.row.status === "retired") {
    return { ok: false, error: "은퇴한 신발은 기본 신발로 지정할 수 없습니다. 먼저 복귀해 주세요." };
  }
  const cleared = await clearOtherDefaults(db, memberId, shoeId);
  if (cleared.error) return { ok: false, error: cleared.error };
  const { error } = await db
    .from("crew_member_shoes")
    .update({ is_default: true, status: "active" })
    .eq("id", shoeId)
    .eq("member_id", memberId);
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, board: await loadShoeBoard(db, memberId) };
}

/** 은퇴 — 기본 신발이면 다른 활성 신발을 기본으로 올린다 */
export async function retireMemberShoe(
  db: SupabaseClient,
  memberId: string,
  shoeId: string,
): Promise<ShoeBoardResult> {
  const owned = await getOwnedShoe(db, memberId, shoeId);
  if (!owned.row) return { ok: false, error: owned.error ?? "신발을 찾을 수 없습니다." };
  const { error } = await db
    .from("crew_member_shoes")
    .update({ status: "retired", is_default: false })
    .eq("id", shoeId)
    .eq("member_id", memberId);
  if (error) return { ok: false, error: friendlyDbError(error) };
  const ensured = await ensureDefaultShoe(db, memberId, shoeId);
  if (ensured.error) return { ok: false, error: ensured.error };
  return { ok: true, board: await loadShoeBoard(db, memberId) };
}

/** 은퇴 → 복귀 (기본 신발이 없으면 이 신발을 기본으로) */
export async function restoreMemberShoe(
  db: SupabaseClient,
  memberId: string,
  shoeId: string,
): Promise<ShoeBoardResult> {
  const owned = await getOwnedShoe(db, memberId, shoeId);
  if (!owned.row) return { ok: false, error: owned.error ?? "신발을 찾을 수 없습니다." };
  if (owned.row.status === "active") {
    return { ok: true, board: await loadShoeBoard(db, memberId) };
  }
  const { error } = await db
    .from("crew_member_shoes")
    .update({ status: "active" })
    .eq("id", shoeId)
    .eq("member_id", memberId);
  if (error) return { ok: false, error: friendlyDbError(error) };
  const ensured = await ensureDefaultShoe(db, memberId);
  if (ensured.error) return { ok: false, error: ensured.error };
  return { ok: true, board: await loadShoeBoard(db, memberId) };
}

/** 삭제 — 연결된 기록은 미지정(shoe_id NULL)으로 되돌리고 삭제 */
export async function deleteMemberShoe(
  db: SupabaseClient,
  memberId: string,
  shoeId: string,
): Promise<ShoeBoardResult> {
  const owned = await getOwnedShoe(db, memberId, shoeId);
  if (!owned.row) return { ok: false, error: owned.error ?? "신발을 찾을 수 없습니다." };

  const { error: unlinkError } = await db
    .from("crew_mileage_logs")
    .update({ shoe_id: null, updated_at: new Date().toISOString() })
    .eq("member_id", memberId)
    .eq("shoe_id", shoeId);
  if (unlinkError) return { ok: false, error: friendlyDbError(unlinkError) };

  const { error } = await db
    .from("crew_member_shoes")
    .delete()
    .eq("id", shoeId)
    .eq("member_id", memberId);
  if (error) return { ok: false, error: friendlyDbError(error) };

  const ensured = await ensureDefaultShoe(db, memberId, shoeId);
  if (ensured.error) return { ok: false, error: ensured.error };
  return { ok: true, board: await loadShoeBoard(db, memberId) };
}

export type AssignLogShoeResult =
  | { ok: true; log: { id: string; shoe_id: string | null }; board: ShoeBoard }
  | { ok: false; error: string; status?: number };

/** 기록 1건의 착용 신발 변경 (shoeId = null → 없음/미지정) */
export async function assignShoeToLog(
  db: SupabaseClient,
  memberId: string,
  logId: string,
  shoeId: string | null,
): Promise<AssignLogShoeResult> {
  const { data: logRow, error: logError } = await db
    .from("crew_mileage_logs")
    .select("id, member_id")
    .eq("id", logId)
    .eq("member_id", memberId)
    .maybeSingle();
  if (logError) return { ok: false, error: friendlyDbError(logError), status: 500 };
  if (!logRow) return { ok: false, error: "기록을 찾을 수 없습니다.", status: 404 };

  if (shoeId) {
    const owned = await getOwnedShoe(db, memberId, shoeId);
    if (!owned.row) return { ok: false, error: owned.error ?? "선택한 신발을 찾을 수 없습니다.", status: 400 };
  }

  const { error } = await db
    .from("crew_mileage_logs")
    .update({ shoe_id: shoeId, updated_at: new Date().toISOString() })
    .eq("id", logId)
    .eq("member_id", memberId);
  if (error) return { ok: false, error: friendlyDbError(error), status: 500 };

  const board = await loadShoeBoard(db, memberId);
  return { ok: true, log: { id: logId, shoe_id: shoeId }, board };
}
