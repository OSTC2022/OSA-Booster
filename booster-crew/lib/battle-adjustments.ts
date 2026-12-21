import { getDb } from "@/lib/supabase";
import type { CrewBattleAdjustmentRow } from "@/lib/types";

export type BattleAdjustmentMap = Map<string, Pick<CrewBattleAdjustmentRow, "crew_id" | "hidden" | "rank_override" | "note">>;

/** 시즌별 대항전 순위 제외(숨김)/순위 조정 설정을 crew_id 맵으로 읽는다 */
export async function getBattleAdjustments(seasonId: string): Promise<BattleAdjustmentMap> {
  const map: BattleAdjustmentMap = new Map();
  if (!seasonId) return map;
  try {
    const db = getDb();
    const { data, error } = await db
      .from("crew_battle_adjustments")
      .select("crew_id, hidden, rank_override, note")
      .eq("season_id", seasonId);
    if (error) {
      console.error("[battle-adjustments] load", error.message);
      return map;
    }
    for (const row of (data as Pick<CrewBattleAdjustmentRow, "crew_id" | "hidden" | "rank_override" | "note">[]) ?? []) {
      map.set(row.crew_id, row);
    }
  } catch (error) {
    console.error("[battle-adjustments] load", error instanceof Error ? error.message : error);
  }
  return map;
}

/**
 * 기본 정렬(총 누적 거리 순) 목록에 운영자 설정을 적용한다.
 *  · hidden = true 인 크루는 목록에서 제외
 *  · rank_override 가 있으면 그 순위(1-based) 자리에 배치, 나머지는 기본 순서대로 빈 자리를 채운다.
 */
export function orderByAdjustments<T extends { crew: { id: string } }>(
  sorted: T[],
  adjustments: BattleAdjustmentMap,
): T[] {
  const visible = sorted.filter((item) => !adjustments.get(item.crew.id)?.hidden);
  const n = visible.length;
  if (n === 0) return [];
  const slots: Array<T | null> = new Array(n).fill(null);
  const rest: T[] = [];
  for (const item of visible) {
    const ov = adjustments.get(item.crew.id)?.rank_override;
    if (typeof ov === "number" && Number.isInteger(ov) && ov >= 1 && ov <= n) {
      let idx = ov - 1;
      while (idx < n && slots[idx] !== null) idx += 1;
      if (idx < n) {
        slots[idx] = item;
        continue;
      }
    }
    rest.push(item);
  }
  let r = 0;
  for (let i = 0; i < n; i += 1) {
    if (slots[i] === null) {
      slots[i] = rest[r] ?? null;
      r += 1;
    }
  }
  return slots.filter((s): s is T => s !== null);
}
