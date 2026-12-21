export const LOUNGE_CATEGORIES = [
  { id: "joint_run", label: "합동런·교류전", icon: "🤝", desc: "다른 크루와 함께 달리기 · 교류전 제안" },
  { id: "race", label: "대회 정보", icon: "🏅", desc: "대회 일정 · 후기 · 동행 모집" },
  { id: "tips", label: "코스·러닝팁", icon: "🗺️", desc: "추천 코스 · 훈련 · 영양 팁" },
  { id: "gear", label: "장비 후기", icon: "🎽", desc: "러닝화 · 워치 · 장비 후기" },
  { id: "free", label: "자유", icon: "💬", desc: "크루 간 자유로운 이야기" },
] as const;

export type LoungeCategory = (typeof LOUNGE_CATEGORIES)[number]["id"];

export function isLoungeCategory(value: unknown): value is LoungeCategory {
  return LOUNGE_CATEGORIES.some((c) => c.id === value);
}

export function loungeCategoryMeta(id: string | null | undefined) {
  return LOUNGE_CATEGORIES.find((c) => c.id === id) ?? LOUNGE_CATEGORIES[4];
}

export function loungeBadgeClass(id: string): string {
  switch (id) {
    case "joint_run":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "race":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "tips":
      return "bg-sky-50 text-sky-700 border-sky-200";
    case "gear":
      return "bg-violet-50 text-violet-700 border-violet-200";
    default:
      return "bg-slate-50 text-slate-700 border-slate-200";
  }
}
