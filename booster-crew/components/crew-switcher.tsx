"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { CREW_MAIN_CHANGE_EVENT, type CrewMainChangeDetail } from "@/components/competition-star-button";

export type SwitchCrewItem = {
  id: string;
  name: string;
  color: string;
  role?: string;
  isPrimary?: boolean;
  isCompetitionCrew?: boolean;
};

/**
 * 소속 크루(최대 2개) 사이 전환 — POST /api/crew/switch 로 활성 크루 쿠키를 바꾸고 그 크루방으로 이동.
 *  · variant="menu"  : 헤더 프로필 드롭다운 · 모바일 메뉴용 목록 행
 *  · variant="chips" : 크루방 상단 탭 우측용 칩
 */
export function CrewSwitcher({
  crews,
  activeCrewId,
  variant = "menu",
  onSwitched,
}: {
  crews: SwitchCrewItem[];
  activeCrewId: string | null;
  variant?: "menu" | "chips";
  onSwitched?: () => void;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // 메인(대항전 대표) 크루 별표 — 별표 버튼의 낙관적 변경을 전환기에도 즉시 반영
  const mainFromProps = crews.find((c) => c.isCompetitionCrew)?.id ?? null;
  const [mainOverride, setMainOverride] = useState<string | null>(null);
  const [prevMainFromProps, setPrevMainFromProps] = useState<string | null>(mainFromProps);
  if (prevMainFromProps !== mainFromProps) {
    setPrevMainFromProps(mainFromProps);
    setMainOverride(null);
  }
  useEffect(() => {
    function onMainChange(event: Event) {
      const detail = (event as CustomEvent<CrewMainChangeDetail>).detail;
      if (!detail) return;
      if (detail.reset) {
        setMainOverride(null);
        return;
      }
      if (detail.crewId) setMainOverride(detail.crewId);
    }
    window.addEventListener(CREW_MAIN_CHANGE_EVENT, onMainChange);
    return () => window.removeEventListener(CREW_MAIN_CHANGE_EVENT, onMainChange);
  }, []);
  const isMainCrew = (c: SwitchCrewItem) => (mainOverride ? c.id === mainOverride : Boolean(c.isCompetitionCrew));
  if (crews.length === 0) return null;

  async function switchTo(crewId: string) {
    if (busyId) return;
    if (crewId === activeCrewId) {
      onSwitched?.();
      router.push(`/crews/${crewId}/room`);
      return;
    }
    setBusyId(crewId);
    setErr(null);
    try {
      const res = await fetch("/api/crew/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crewId }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || data.ok !== true) {
        throw new Error(data.error || "크루를 전환하지 못했습니다.");
      }
      onSwitched?.();
      router.push(`/crews/${crewId}/room`);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "크루를 전환하지 못했습니다.");
    } finally {
      setBusyId(null);
    }
  }

  if (variant === "chips") {
    return (
      /* display:contents — 부모 탭 스트립(1줄 flex · 2줄 grid)의 칸으로 직접 들어가 다른 탭들과 줄을 맞춘다 */
      <span className="contents" data-testid="crew-switcher-chips">
        {crews.map((c) => {
          const active = c.id === activeCrewId;
          return (
            <button
              key={c.id}
              type="button"
              data-testid={`crew-switch-chip-${c.id}`}
              aria-pressed={active}
              disabled={busyId !== null}
              onClick={() => void switchTo(c.id)}
              title={active ? `${c.name} (현재 크루방)` : `${c.name} 크루방으로 전환`}
              className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-[12px] font-extrabold whitespace-nowrap transition-colors ${
                active
                  ? "border-blue-300 bg-blue-50 text-blue-700"
                  : "border-sky-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
              } disabled:opacity-60`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: c.color }} aria-hidden="true" />
              {busyId === c.id ? "전환 중…" : c.name}
              {isMainCrew(c) ? (
                <span
                  aria-label="메인 크루"
                  title="메인 크루 (대항전)"
                  data-testid={`crew-switch-chip-star-${c.id}`}
                  data-star-state={isMainCrew(c) ? "on" : "off"}
                  className="text-[12px] leading-none text-amber-500"
                >
                  ★
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  data-testid={`crew-switch-chip-star-${c.id}`}
                  data-star-state="off"
                  className="text-[12px] leading-none text-slate-300"
                >
                  ☆
                </span>
              )}
            </button>
          );
        })}
        {err ? (
          <span role="alert" className="text-[11px] font-bold text-rose-600">
            {err}
          </span>
        ) : null}
      </span>
    );
  }

  return (
    <div data-testid="crew-switcher-menu" className="mt-1 border-t border-sky-100 pt-1">
      <div className="px-3 pb-1 pt-1 text-[10px] font-extrabold tracking-wide text-slate-400">
        내 크루 전환 · {crews.length}개
      </div>
      {crews.map((c) => {
        const active = c.id === activeCrewId;
        return (
          <button
            key={c.id}
            type="button"
            data-testid={`crew-switch-menu-${c.id}`}
            aria-pressed={active}
            disabled={busyId !== null}
            onClick={() => void switchTo(c.id)}
            className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[12.5px] font-bold transition-colors ${
              active ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-sky-50 hover:text-blue-700"
            } disabled:opacity-60`}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
            {isMainCrew(c) ? (
              <span
                aria-label="메인 크루"
                title="메인 크루 (대항전)"
                data-testid={`crew-switch-menu-star-${c.id}`}
                data-star-state="on"
                className="shrink-0 text-[12px] leading-none text-amber-500"
              >
                ★
              </span>
            ) : (
              <span
                aria-hidden="true"
                data-testid={`crew-switch-menu-star-${c.id}`}
                data-star-state="off"
                className="shrink-0 text-[12px] leading-none text-slate-300"
              >
                ☆
              </span>
            )}
            {active ? (
              <span className="shrink-0 rounded-full bg-blue-600 px-1.5 py-0.5 text-[9.5px] font-extrabold text-white">현재</span>
            ) : busyId === c.id ? (
              <span className="shrink-0 text-[10px] text-slate-400">전환 중…</span>
            ) : null}
          </button>
        );
      })}
      {err ? (
        <p role="alert" className="px-3 pb-1 text-[11px] font-bold text-rose-600">
          {err}
        </p>
      ) : null}
    </div>
  );
}
