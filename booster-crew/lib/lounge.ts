export const LOUNGE_CATEGORIES = [
  { id: "info", label: "정보공유", icon: "💡", desc: "훈련·코스·영양·대회 준비 정보를 나눠요" },
  { id: "race", label: "대회", icon: "🏅", desc: "대회 일정 · 후기 · 함께 나갈 사람 모집" },
  { id: "gear", label: "장비", icon: "🎽", desc: "러닝화 · 워치 · 장비 후기와 추천" },
  { id: "crew", label: "크루자랑", icon: "📣", desc: "우리 크루 자랑 · 합동런·교류 제안" },
  { id: "question", label: "질문", icon: "❓", desc: "러닝 고민 · 훈련 질문을 자유롭게" },
] as const;

export type LoungeCategory = (typeof LOUNGE_CATEGORIES)[number]["id"];

export const LOUNGE_PAGE_SIZE = 15;

export function isLoungeCategory(value: unknown): value is LoungeCategory {
  return LOUNGE_CATEGORIES.some((c) => c.id === value);
}

export function loungeCategoryMeta(id: string | null | undefined) {
  return LOUNGE_CATEGORIES.find((c) => c.id === id) ?? LOUNGE_CATEGORIES[4];
}

export function loungeBadgeClass(id: string): string {
  switch (id) {
    case "info":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "race":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "gear":
      return "bg-violet-50 text-violet-700 border-violet-200";
    case "crew":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    default:
      return "bg-slate-50 text-slate-700 border-slate-200";
  }
}
