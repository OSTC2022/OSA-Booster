/** 회원 대표 PB(featured_pb) 공용 헬퍼 */

export type FeaturedPbKey = "5k" | "10k" | "half" | "full";

export const FEATURED_PB_OPTIONS: Array<{ id: FeaturedPbKey; label: string; short: string }> = [
  { id: "5k", label: "5K", short: "5K" },
  { id: "10k", label: "10K", short: "10K" },
  { id: "half", label: "Half", short: "HALF" },
  { id: "full", label: "Full", short: "FULL" },
];

export function normalizeFeaturedPb(value: unknown): FeaturedPbKey {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
  if (raw === "5k" || raw === "10k" || raw === "half" || raw === "full") return raw;
  if (raw === "5km") return "5k";
  if (raw === "10km") return "10k";
  if (raw === "하프" || raw === "halfmarathon") return "half";
  if (raw === "풀" || raw === "풀코스" || raw === "fullmarathon") return "full";
  return "full";
}

export function featuredPbLabel(key: string | null | undefined): string {
  const id = normalizeFeaturedPb(key);
  return FEATURED_PB_OPTIONS.find((o) => o.id === id)?.label ?? "Full";
}

export function featuredPbValue(
  key: string | null | undefined,
  pbs: { pb5k?: string | null; pb10k?: string | null; pbHalf?: string | null; pbFull?: string | null },
): string | null {
  const id = normalizeFeaturedPb(key);
  const value =
    id === "5k" ? pbs.pb5k : id === "10k" ? pbs.pb10k : id === "half" ? pbs.pbHalf : pbs.pbFull;
  const trimmed = (value ?? "").trim();
  return trimmed || null;
}
