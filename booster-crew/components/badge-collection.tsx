"use client";

import { useState } from "react";

import {
  countEarnedBadges,
  pickTopEarnedBadges,
  type BadgeCategory,
  type BadgeTheme,
  type MemberBadgeResult,
} from "@/lib/badges";

/** 뱃지 테마별 원형 메달 스타일 (Tailwind 정적 클래스 맵) */
export const BADGE_THEME: Record<
  BadgeTheme,
  { medal: string; ring: string; chip: string; bar: string }
> = {
  gold: {
    medal: "from-amber-200 via-yellow-400 to-amber-600",
    ring: "ring-amber-300",
    chip: "border-amber-200 bg-amber-50 text-amber-800",
    bar: "bg-amber-500",
  },
  fire: {
    medal: "from-orange-400 via-rose-500 to-red-600",
    ring: "ring-rose-300",
    chip: "border-rose-200 bg-rose-50 text-rose-700",
    bar: "bg-rose-500",
  },
  amber: {
    medal: "from-amber-300 via-orange-400 to-orange-600",
    ring: "ring-orange-300",
    chip: "border-orange-200 bg-orange-50 text-orange-700",
    bar: "bg-orange-500",
  },
  blue: {
    medal: "from-sky-400 via-blue-500 to-indigo-600",
    ring: "ring-blue-300",
    chip: "border-blue-200 bg-blue-50 text-blue-700",
    bar: "bg-blue-500",
  },
  emerald: {
    medal: "from-emerald-300 via-emerald-500 to-teal-600",
    ring: "ring-emerald-300",
    chip: "border-emerald-200 bg-emerald-50 text-emerald-700",
    bar: "bg-emerald-500",
  },
  ice: {
    medal: "from-sky-100 via-cyan-200 to-sky-400",
    ring: "ring-sky-300",
    chip: "border-sky-200 bg-sky-50 text-sky-700",
    bar: "bg-sky-400",
  },
  obsidian: {
    medal: "from-slate-600 via-slate-900 to-violet-900",
    ring: "ring-violet-300",
    chip: "border-violet-200 bg-violet-50 text-violet-700",
    bar: "bg-violet-500",
  },
  sky: {
    medal: "from-sky-300 via-sky-500 to-blue-600",
    ring: "ring-sky-300",
    chip: "border-sky-200 bg-sky-50 text-sky-700",
    bar: "bg-sky-500",
  },
  violet: {
    medal: "from-violet-300 via-purple-500 to-indigo-600",
    ring: "ring-violet-300",
    chip: "border-violet-200 bg-violet-50 text-violet-700",
    bar: "bg-violet-500",
  },
  orange: {
    medal: "from-amber-300 via-orange-500 to-rose-500",
    ring: "ring-orange-300",
    chip: "border-orange-200 bg-orange-50 text-orange-700",
    bar: "bg-orange-500",
  },
};

const CATEGORY_LABEL: Record<BadgeCategory, string> = {
  marathon: "마라톤 공식 인증",
  mileage: "월간 마일리지",
  activity: "활동",
};

/** /me — 나의 뱃지 컬렉션 (원형 메달 그리드 + 탭하면 조건·진행률 상세) */
export function BadgeCollection({ badges }: { badges: MemberBadgeResult[] }) {
  const earnedCount = countEarnedBadges(badges);
  const topEarned = pickTopEarnedBadges(badges, 1)[0] ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    badges.find((b) => b.id === selectedId) ?? topEarned ?? badges[0] ?? null;

  return (
    <section className="panel p-5" id="badges" data-testid="badge-collection">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-extrabold text-slate-900">🏅 나의 뱃지 컬렉션</h2>
        <span
          data-testid="badge-earned-count"
          className="shrink-0 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-slate-600"
        >
          획득 <b className="text-blue-700">{earnedCount}</b> / {badges.length}
        </span>
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
        마라톤 공식 인증 기록 · 월간 마일리지 · 연속 러닝으로 자동 획득됩니다. 뱃지를 눌러 획득 조건과 진행률을
        확인해 보세요.
      </p>

      <div className="mt-4 grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-6" data-testid="badge-grid">
        {badges.map((b) => {
          const st = BADGE_THEME[b.theme];
          const isSelected = selected?.id === b.id;
          return (
            <button
              key={b.id}
              type="button"
              data-testid={`badge-${b.id}`}
              data-earned={b.earned ? "true" : "false"}
              aria-pressed={isSelected}
              onClick={() => setSelectedId(b.id)}
              className={`group flex flex-col items-center gap-1.5 rounded-xl p-1 text-center transition-colors ${
                isSelected ? "bg-sky-50" : "hover:bg-sky-50/60"
              }`}
              title={`${b.name} — ${b.requirement}`}
            >
              <span
                className={`relative flex h-[58px] w-[58px] items-center justify-center rounded-full bg-gradient-to-br ${st.medal} ${
                  b.earned
                    ? `shadow-[0_8px_18px_-8px_rgba(15,23,42,0.5)] ring-2 ring-offset-2 ring-offset-white ${st.ring}`
                    : "opacity-40 grayscale"
                }`}
              >
                <span className="text-[26px] leading-none drop-shadow-[0_2px_3px_rgba(0,0,0,0.3)]">
                  {b.emoji}
                </span>
                {!b.earned && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -bottom-1 flex h-[22px] w-[22px] items-center justify-center rounded-full border border-slate-200 bg-white text-[11px] shadow-sm"
                  >
                    🔒
                  </span>
                )}
              </span>
              <span
                className={`w-full truncate text-[10px] leading-tight font-extrabold sm:text-[11px] ${
                  b.earned ? "text-slate-800" : "text-slate-400"
                }`}
              >
                {b.name}
              </span>
            </button>
          );
        })}
      </div>

      {selected && (
        <div
          data-testid="badge-detail"
          data-badge-id={selected.id}
          data-earned={selected.earned ? "true" : "false"}
          className={`mt-4 rounded-2xl border p-3.5 ${
            selected.earned ? BADGE_THEME[selected.theme].chip : "border-slate-200 bg-slate-50"
          }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${
                BADGE_THEME[selected.theme].medal
              } ${selected.earned ? "" : "opacity-40 grayscale"}`}
            >
              <span className="text-[20px] leading-none">{selected.emoji}</span>
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[13.5px] font-extrabold text-slate-900">{selected.name}</span>
                {selected.earned ? (
                  <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                    획득 완료
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    미획득
                  </span>
                )}
                <span className="text-[10.5px] font-bold text-slate-500">
                  · {CATEGORY_LABEL[selected.category]}
                </span>
              </div>
              <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">
                {selected.hint}{" "}
                <span className="block text-slate-500">
                  조건 · <b className="text-slate-800">{selected.requirement}</b>
                </span>
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/80 ring-1 ring-black/5">
                <div
                  className={`h-full rounded-full ${BADGE_THEME[selected.theme].bar}`}
                  style={{ width: `${selected.earned ? 100 : Math.max(4, Math.min(99, selected.progressPct))}%` }}
                />
              </div>
              <div
                data-testid="badge-progress-label"
                className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10.5px] font-bold text-slate-600"
              >
                <span>{selected.progressLabel}</span>
                <span className="tabular-nums text-slate-500">{selected.earned ? 100 : selected.progressPct}%</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** MY CARD · 프로필 모달용 — 대표 획득 뱃지 최대 N개 미니 칩 */
export function MemberBadgeMiniRow({
  badges,
  max = 3,
  testId = "member-badges-mini",
}: {
  badges: MemberBadgeResult[];
  max?: number;
  testId?: string;
}) {
  const total = countEarnedBadges(badges);
  if (total === 0) return null;
  const top = pickTopEarnedBadges(badges, max);
  const rest = total - top.length;
  return (
    <div data-testid={testId} className="flex flex-wrap items-center gap-1.5">
      {top.map((b) => (
        <span
          key={b.id}
          data-testid={`mini-badge-${b.id}`}
          title={`${b.name} · ${b.requirement}`}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold sm:text-[10.5px] ${BADGE_THEME[b.theme].chip}`}
        >
          <span aria-hidden="true">{b.emoji}</span>
          {b.name}
        </span>
      ))}
      {rest > 0 && (
        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
          +{rest}
        </span>
      )}
    </div>
  );
}
