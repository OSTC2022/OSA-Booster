"use client";

import { useCallback, useEffect, useState } from "react";

import { formatDuration, formatKm, formatKm2 } from "@/lib/format";
import { formatKstShort } from "@/lib/room";

type Profile = {
  id: string;
  name: string;
  crew: { id: string; name: string; color: string } | null;
  team: { name: string; color: string } | null;
  crewRole: string;
  platformRole: string;
  garminConnected: boolean;
  bio: string | null;
  pbs: { pb5k: string | null; pb10k: string | null; pbHalf: string | null; pbFull: string | null };
  stats: {
    seasonName: string | null;
    seasonKm: number;
    monthKm: number;
    totalKm: number;
    totalRuns: number;
    avgPace: string | null;
  };
  recentLogs: {
    id: string;
    activityDate: string;
    distanceKm: number;
    creditedKm: number;
    durationSeconds: number | null;
    activityType: string;
    activityLabel: string;
    source: "garmin" | "manual";
    ruleNote: string | null;
    memo: string | null;
  }[];
};

const ROLE_LABEL: Record<string, string> = { owner: "크루장", manager: "운영진", member: "크루원" };

/**
 * 크루원 이름 클릭 → 프로필 카드(모달).
 * 소속 크루·팀·역할·가민 배지 + 이번 시즌/월 기록 요약 + PB + 최근 러닝 기록.
 */
export function MemberNameButton({
  memberId,
  name,
  className = "",
}: {
  memberId: string;
  name: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch(`/api/members/${memberId}`)
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (!res.ok || data.ok !== true) {
          throw new Error(typeof data.error === "string" ? data.error : "프로필을 불러오지 못했습니다.");
        }
        if (!cancelled) setProfile(data.profile as Profile);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "프로필을 불러오지 못했습니다.");
      });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, memberId, close]);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setProfile(null);
          setError(null);
          setOpen(true);
        }}
        className={`inline-flex items-center gap-1 rounded-md text-left underline-offset-2 hover:underline ${className}`}
        title={`${name} 프로필 보기`}
      >
        {name}
        <span aria-hidden className="text-[10px] opacity-60">
          ⓘ
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={close}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${name} 프로필`}
            className="panel max-h-[88vh] w-full max-w-lg overflow-y-auto p-5"
            onClick={(e) => e.stopPropagation()}
          >
            {error ? (
              <div className="py-6 text-center">
                <p className="text-[13px] text-red-200">{error}</p>
                <button type="button" className="btn-ghost mt-3" onClick={close}>
                  닫기
                </button>
              </div>
            ) : !profile ? (
              <p className="py-10 text-center text-[13px] text-slate-400">프로필 불러오는 중…</p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-extrabold text-white"
                      style={{ background: profile.crew?.color ?? "#ff6a2a" }}
                    >
                      {profile.name.slice(0, 1)}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[18px] font-extrabold text-white">{profile.name}</span>
                        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                          {ROLE_LABEL[profile.crewRole] ?? "크루원"}
                        </span>
                        {profile.platformRole === "admin" && (
                          <span className="rounded-full bg-ember-500/20 px-2 py-0.5 text-[10px] font-bold text-ember-300">
                            플랫폼 관리자
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        {profile.crew && (
                          <span
                            className="rounded-full px-2 py-0.5"
                            style={{ background: `${profile.crew.color}22`, color: profile.crew.color }}
                          >
                            {profile.crew.name}
                          </span>
                        )}
                        {profile.team && (
                          <span
                            className="rounded-full px-2 py-0.5"
                            style={{ background: `${profile.team.color}22`, color: profile.team.color }}
                          >
                            {profile.team.name}
                          </span>
                        )}
                        {profile.garminConnected ? (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                            ⌚ 가민 연동 인증
                          </span>
                        ) : (
                          <span className="rounded-full bg-white/8 px-2 py-0.5 text-slate-400">
                            직접 입력
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="rounded-lg px-2 py-1 text-[18px] leading-none text-slate-400 hover:bg-white/8 hover:text-white"
                    onClick={close}
                    aria-label="닫기"
                  >
                    ×
                  </button>
                </div>

                {profile.bio && (
                  <p className="rounded-xl border border-white/10 bg-white/4 px-3.5 py-2.5 text-[13px] leading-relaxed text-slate-200">
                    “{profile.bio}”
                  </p>
                )}

                <div className="grid grid-cols-4 gap-2">
                  {[
                    ["5K", profile.pbs.pb5k],
                    ["10K", profile.pbs.pb10k],
                    ["하프", profile.pbs.pbHalf],
                    ["풀코스", profile.pbs.pbFull],
                  ].map(([label, value]) => (
                    <div key={label as string} className="panel-soft px-2 py-2.5 text-center">
                      <div className="text-[10px] font-bold text-slate-400">PB {label}</div>
                      <div className="mt-0.5 truncate text-[13px] font-extrabold text-gold-300">
                        {value || "-"}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="panel-soft px-3 py-2.5 text-center">
                    <div className="text-[10px] font-bold text-slate-400">이번 시즌</div>
                    <div className="text-[17px] font-extrabold text-gold-300">
                      {formatKm(profile.stats.seasonKm)}km
                    </div>
                  </div>
                  <div className="panel-soft px-3 py-2.5 text-center">
                    <div className="text-[10px] font-bold text-slate-400">이번 달</div>
                    <div className="text-[17px] font-extrabold text-white">
                      {formatKm(profile.stats.monthKm)}km
                    </div>
                  </div>
                  <div className="panel-soft px-3 py-2.5 text-center">
                    <div className="text-[10px] font-bold text-slate-400">총 러닝</div>
                    <div className="text-[17px] font-extrabold text-white">
                      {profile.stats.totalRuns}회
                    </div>
                  </div>
                  <div className="panel-soft px-3 py-2.5 text-center">
                    <div className="text-[10px] font-bold text-slate-400">평균 페이스</div>
                    <div className="text-[17px] font-extrabold text-white">
                      {profile.stats.avgPace ?? "-"}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[12px] font-extrabold text-white">최근 러닝 기록</div>
                  {profile.recentLogs.length === 0 ? (
                    <p className="rounded-xl border border-white/10 bg-white/3 px-3 py-4 text-center text-[12px] text-slate-400">
                      아직 올라온 기록이 없습니다.
                    </p>
                  ) : (
                    <ul className="divide-y divide-white/6 rounded-xl border border-white/10 bg-white/3 px-3">
                      {profile.recentLogs.map((log) => (
                        <li key={log.id} className="flex items-center gap-2 py-2 text-[12px]">
                          <span className="w-12 shrink-0 font-bold text-slate-300">
                            {formatKstShort(log.activityDate)}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-slate-300">
                            {log.activityLabel}
                            {log.durationSeconds ? ` · ${formatDuration(log.durationSeconds)}` : ""}
                            {log.memo ? ` · ${log.memo}` : ""}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                              log.source === "garmin"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-amber-500/15 text-amber-300"
                            }`}
                          >
                            {log.source === "garmin" ? "⌚ 가민" : "✍️ 직접"}
                          </span>
                          <span className="w-16 shrink-0 text-right font-mono font-bold text-gold-300">
                            +{formatKm2(log.creditedKm)}km
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <p className="text-center text-[10px] text-slate-500">
                  프로필(한 줄 소개·PB)은 본인이 [내 기록]에서 수정할 수 있습니다.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
