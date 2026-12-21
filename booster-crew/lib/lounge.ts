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
      return "bg-emerald-500/15 text-emerald-200 border-emerald-400/30";
    case "race":
      return "bg-gold-400/15 text-gold-300 border-gold-400/30";
    case "tips":
      return "bg-sky-500/15 text-sky-200 border-sky-400/30";
    case "gear":
      return "bg-violet-500/15 text-violet-200 border-violet-400/30";
    default:
      return "bg-white/8 text-slate-200 border-white/15";
  }
}
