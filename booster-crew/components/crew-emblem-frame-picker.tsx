"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { CrewEmblem } from "@/components/crew-emblem";
import { UnlockInfoBox } from "@/components/unlock-info";
import { sortUnlockedFirst } from "@/lib/unlocked-first";
import {
  CREW_EMBLEM_FRAMES,
  crewEmblemFrameProgress,
  normalizeCrewEmblemFrameId,
  resolveCrewEmblemDisplay,
  type CrewEmblemFrameId,
  type CrewEmblemStats,
  type CrewEmblemVisualId,
} from "@/lib/crew-emblem-frames";

/**
 * 원형 크루 엠블럼 테두리 선택 (크루장·운영진 전용) — 광장 ⚙ 설정 모달 · /crew 크루 관리 공용
 *  · 컴팩트 가로 슬라이드 바: 1줄 가로 스크롤(flex-nowrap overflow-x-auto snap-x · 스크롤바 숨김)에
 *    칩(너비 68px · 원형 미리보기 46px + 짧은 이름 1줄 + 아주 짧은 상태 1줄)을 나란히 — 390px 모바일에서 4개 이상 + 다음 칩 일부가 보인다
 *  · 맨 위 미리보기는 슬림 1줄 바(원형 42px + 이름·상태 배지 + [적용] 버튼)로 압축해 모달 스크롤을 최소화
 *  · hidePreview=true(⚙ 크루 설정 모달처럼 위에 단일 MY CREW 미리보기 카드가 따로 있는 곳)면 슬림 미리보기 바를 숨기고
 *    상태 배지 + [적용] 버튼을 섹션 헤더 우측으로 옮긴다 — 미리보기 카드 안 원형 엠블럼은 onPreviewChange 로 실시간 연결
 *  · 12종 프리셋(기본 무료 2 + 업적 해금 10) — 해금된 테두리 먼저 · 잠긴 테두리 뒤(lib/unlocked-first.ts)
 *  · 잠긴 프리셋도 탭하면 미리보기가 바뀌고 바 바로 아래 안내 박스에 "해금 조건 + 현재 진행률 + 남은 수치"가 즉시 보인다
 *    (disabled 가 아니므로 모바일 터치에서도 탭 한 번으로 확인 가능 · 저장은 불가)
 *  · [적용] → POST /api/crew/emblem-frame — 서버가 실제 크루 업적을 재검증해 잠긴 프리셋은 403 으로 차단
 */
export function CrewEmblemFramePicker({
  crewId,
  crewName,
  crewColor,
  crewAvatarUrl,
  initialFrame,
  stats: statsProp,
  highlighted = false,
  glow = null,
  onSaved,
  hidePreview = false,
  onPreviewChange,
  testIdPrefix = "crew-emblem-frame",
}: {
  crewId: string;
  crewName: string;
  crewColor: string;
  crewAvatarUrl?: string | null;
  /** crews.emblem_frame 저장값 (null = 자동) */
  initialFrame: string | null;
  stats: CrewEmblemStats;
  /** 활성 점수 TOP 3 — 저장값이 없을 때 자동 골드 강조 */
  highlighted?: boolean;
  /** 크루 목표 달성 글로우 (저장값이 없을 때 자동 표시) */
  glow?: "blue" | "gold" | null;
  /** 저장 성공 콜백 (광장 그리드·상세 모달 즉시 반영용) */
  onSaved?: (next: CrewEmblemFrameId, stats: CrewEmblemStats) => void;
  /** true 면 슬림 1줄 미리보기 바를 숨기고 헤더 우측에 상태 배지 + [적용] 만 둔다 (⚙ 크루 설정 모달 단일 미리보기 카드용) */
  hidePreview?: boolean;
  /** 미리보기(선택·잠김 미리보기) 테두리가 바뀔 때마다 부모 미리보기 카드에 알린다 */
  onPreviewChange?: (visualId: CrewEmblemVisualId, info: { locked: boolean; dirty: boolean }) => void;
  testIdPrefix?: string;
}) {
  const [savedStored, setSavedStored] = useState<CrewEmblemFrameId | null>(() =>
    normalizeCrewEmblemFrameId(initialFrame),
  );
  const [picked, setPicked] = useState<CrewEmblemFrameId | null>(() => normalizeCrewEmblemFrameId(initialFrame));
  // 서버 props 가 바뀌면(다른 곳에서 저장 후 router.refresh 등) 저장값 동기화
  const initialNorm = normalizeCrewEmblemFrameId(initialFrame);
  const [syncedInitial, setSyncedInitial] = useState<CrewEmblemFrameId | null>(initialNorm);
  if (initialNorm !== syncedInitial) {
    setSyncedInitial(initialNorm);
    setSavedStored(initialNorm);
    setPicked(initialNorm);
  }
  const [lockedId, setLockedId] = useState<CrewEmblemFrameId | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [stats, setStats] = useState<CrewEmblemStats>(statsProp);
  const statsSig = `${statsProp.memberCount ?? ""}|${statsProp.totalKm ?? ""}|${statsProp.regularRunCount ?? ""}|${statsProp.attendanceCount ?? ""}|${statsProp.earnedBadges ?? ""}|${statsProp.scoreRank ?? ""}|${statsProp.totalCrews ?? ""}|${statsProp.unlockAll === true ? 1 : 0}`;
  const [syncedStatsSig, setSyncedStatsSig] = useState(statsSig);
  if (statsSig !== syncedStatsSig) {
    // 서버가 새 통계를 내려주면 반영 (값이 같으면 그대로)
    setSyncedStatsSig(statsSig);
    setStats(statsProp);
  }

  const rowRef = useRef<HTMLDivElement>(null);

  const savedDisplay = useMemo(
    () =>
      resolveCrewEmblemDisplay({
        stored: savedStored,
        stats,
        highlighted,
        glow,
      }),
    [savedStored, stats, highlighted, glow],
  );
  const draftDisplay = useMemo(
    () =>
      resolveCrewEmblemDisplay({
        stored: picked,
        stats,
        highlighted,
        glow,
      }),
    [picked, stats, highlighted, glow],
  );
  const previewVisualId: CrewEmblemVisualId = lockedId ?? draftDisplay.visualId;
  const previewFrame = CREW_EMBLEM_FRAMES.find((f) => f.id === previewVisualId) ?? CREW_EMBLEM_FRAMES[0];
  const lockedFrame = lockedId ? (CREW_EMBLEM_FRAMES.find((f) => f.id === lockedId) ?? null) : null;
  const lockedProgress = lockedFrame ? crewEmblemFrameProgress(lockedFrame, stats) : null;
  // 해금된(사용 가능한) 테두리를 앞으로, 잠긴 테두리를 뒤로 — 각 그룹 안에서는 기존 프리셋 순서 유지
  const sortedFrames = sortUnlockedFirst(CREW_EMBLEM_FRAMES, (f) => crewEmblemFrameProgress(f, stats).unlocked);

  const dirty = picked !== savedStored;
  const pickedFrame = picked ? (CREW_EMBLEM_FRAMES.find((f) => f.id === picked) ?? null) : null;
  const pickedLocked = pickedFrame ? !crewEmblemFrameProgress(pickedFrame, stats).unlocked : false;
  const canApply = dirty && !pickedLocked && lockedFrame == null && !busy;

  // 현재(미리보기) 칩이 가로 화면 밖이면 첫 표시 때만 최소 거리로 끌어와 보이게 한다
  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>('[data-active="true"]');
    if (!activeEl) return;
    const r = el.getBoundingClientRect();
    const a = activeEl.getBoundingClientRect();
    if (r.width === 0 || a.width === 0) return;
    if (a.left < r.left + 4 || a.right > r.right - 4) {
      const max = Math.max(0, el.scrollWidth - el.clientWidth);
      el.scrollLeft = Math.max(0, Math.min(max, el.scrollLeft + (a.left - r.left) - 8));
    }
  }, []);

  // 잠긴 프리셋 안내 박스가 모달 뷰포트 밖이면 부드럽게 보이도록 스크롤
  useEffect(() => {
    if (!lockedId) return;
    const raf = window.requestAnimationFrame(() => {
      document
        .querySelector(`[data-testid="${testIdPrefix}-locked-info"]`)
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [lockedId, testIdPrefix]);

  function pickFrame(frameId: CrewEmblemFrameId) {
    const frame = CREW_EMBLEM_FRAMES.find((f) => f.id === frameId);
    if (!frame) return;
    setError(null);
    setSavedMsg(null);
    const progress = crewEmblemFrameProgress(frame, stats);
    if (!progress.unlocked) {
      // 잠긴 프리셋 — 저장하지 않고 미리보기 + 해금 조건·진행률 안내만 보여 준다
      setLockedId(frameId);
      return;
    }
    setLockedId(null);
    setPicked(frameId);
  }

  async function applyFrame() {
    if (!picked || !canApply) return;
    setBusy(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/crew/emblem-frame", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crewId, frame: picked }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "테두리를 저장하지 못했습니다.");
      }
      const nextStored = normalizeCrewEmblemFrameId(data.emblemFrame ?? picked) ?? picked;
      setSavedStored(nextStored);
      setPicked(nextStored);
      setLockedId(null);
      const nextStats = (data.emblemStats as CrewEmblemStats | undefined) ?? stats;
      setStats(nextStats);
      setSavedMsg("원형 크루 테두리를 적용했습니다.");
      onSaved?.(nextStored, nextStats);
    } catch (err) {
      setError(err instanceof Error ? err.message : "테두리를 저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  const autoSource = savedDisplay.source === "auto-highlight" || savedDisplay.source === "auto-glow";
  const previewBadgeText = lockedFrame ? "🔒 잠김 · 미리보기" : dirty ? "선택됨 · 적용 전" : autoSource ? "자동 적용 중" : "적용 중";
  const previewBadgeClass = lockedFrame
    ? "bg-amber-100 text-amber-700"
    : dirty
      ? "bg-blue-100 text-blue-700"
      : "bg-emerald-100 text-emerald-700";
  const applyLabel = busy ? "저장 중…" : lockedFrame || pickedLocked ? "🔒 잠김" : dirty ? "적용" : "적용됨";

  // 미리보기 테두리(선택·잠김 미리보기)가 바뀌면 부모의 단일 미리보기 카드에 즉시 알린다
  const onPreviewChangeRef = useRef(onPreviewChange);
  onPreviewChangeRef.current = onPreviewChange;
  useEffect(() => {
    onPreviewChangeRef.current?.(previewVisualId, { locked: lockedFrame != null, dirty });
  }, [previewVisualId, lockedFrame, dirty]);

  return (
    <div
      data-testid={`${testIdPrefix}-section`}
      data-preview-frame={previewVisualId}
      data-preview-locked={lockedFrame ? "true" : "false"}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="text-[11.5px] font-extrabold whitespace-nowrap text-slate-700">🖼️ 원형 크루 엠블럼 테두리</span>
        {hidePreview ? (
          <span className="flex shrink-0 items-center gap-1.5">
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] leading-none font-extrabold whitespace-nowrap ${previewBadgeClass}`}
              data-testid={`${testIdPrefix}-preview-badge`}
            >
              {previewBadgeText}
            </span>
            <button
              type="button"
              data-testid={`${testIdPrefix}-apply`}
              disabled={!canApply}
              onClick={() => void applyFrame()}
              className="btn-primary shrink-0 !h-6 !px-2 !py-0 !text-[10.5px] disabled:opacity-45"
            >
              {applyLabel}
            </button>
          </span>
        ) : (
          <span
            className="truncate text-[10.5px] font-semibold text-slate-400"
            data-testid={`${testIdPrefix}-current`}
          >
            {savedDisplay.source === "selected"
              ? (CREW_EMBLEM_FRAMES.find((f) => f.id === savedDisplay.visualId)?.label ?? "클래식 화이트")
              : savedDisplay.source === "auto-highlight"
                ? "챔피언 골드 · 자동 (TOP 3)"
                : savedDisplay.source === "auto-glow"
                  ? "목표 달성 글로우 · 자동"
                  : "클래식 화이트 (기본)"}
          </span>
        )}
      </div>

      {hidePreview ? (
        /* 단일 미리보기 카드 모드 — 미리보기 바 대신 현재 고른 테두리 이름·설명 1줄 */
        <p
          className="mt-1 truncate text-[10px] leading-snug font-semibold text-slate-500"
          data-testid={`${testIdPrefix}-preview-caption`}
        >
          {lockedFrame ? `🔒 ${previewFrame.label} · 해금 조건 — ${lockedProgress?.condition}` : `${previewFrame.label} · ${previewFrame.desc}`}
        </p>
      ) : (
        /* 슬림 1줄 미리보기 바 — 현재(미리보기) 원형 + 이름·상태 배지 + [적용] */
        <div
          className="mt-1.5 flex items-center gap-2 rounded-xl border border-sky-100 bg-gradient-to-b from-sky-50/70 to-white px-2.5 py-1.5"
          data-testid={`${testIdPrefix}-preview`}
          data-preview-frame={previewVisualId}
        >
          <CrewEmblem
            name={crewName}
            color={crewColor}
            avatarUrl={crewAvatarUrl ?? null}
            visualId={previewVisualId}
            size={34}
            outerTestId={`${testIdPrefix}-preview-ring`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[12px] leading-tight font-extrabold text-slate-900">{previewFrame.label}</span>
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] leading-none font-extrabold whitespace-nowrap ${previewBadgeClass}`}
                data-testid={`${testIdPrefix}-preview-badge`}
              >
                {previewBadgeText}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[10px] leading-snug font-semibold text-slate-500">
              {lockedFrame ? `해금 조건 · ${lockedProgress?.condition}` : previewFrame.desc}
            </p>
          </div>
          <button
            type="button"
            data-testid={`${testIdPrefix}-apply`}
            disabled={!canApply}
            onClick={() => void applyFrame()}
            className="btn-primary shrink-0 !h-7 !px-2.5 !py-0 !text-[11px] disabled:opacity-45"
          >
            {applyLabel}
          </button>
        </div>
      )}

      {/* 프리셋 12종 — 컴팩트 가로 슬라이드 바 (해금 먼저 · 잠김 뒤) */}
      <div
        ref={rowRef}
        className="mt-2 flex flex-nowrap items-stretch gap-1.5 overflow-x-auto pb-1 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label="원형 크루 엠블럼 테두리 선택"
        data-testid={`${testIdPrefix}-grid`}
        data-sorted="unlocked-first"
      >
        {sortedFrames.map((frame) => {
          const progress = crewEmblemFrameProgress(frame, stats);
          const unlocked = progress.unlocked;
          const isActive = previewVisualId === frame.id;
          const isSaved = savedDisplay.visualId === frame.id;
          return (
            <button
              key={frame.id}
              type="button"
              data-testid={`${testIdPrefix}-card-${frame.id}`}
              data-frame-id={frame.id}
              data-locked={unlocked ? "false" : "true"}
              data-active={isActive ? "true" : "false"}
              data-saved={isSaved ? "true" : "false"}
              aria-pressed={isActive}
              aria-label={
                unlocked
                  ? `${frame.label} 테두리${isSaved ? " (적용 중)" : ""}`
                  : `${frame.label} 테두리 — 잠김. ${progress.condition} 달성 시 해금 (${progress.progressText})`
              }
              title={
                unlocked
                  ? `${frame.label}${isSaved ? " · 적용 중" : ""}`
                  : `${frame.label} — 잠김 · ${progress.condition} 달성 시 해금 (${progress.progressText})`
              }
              onClick={() => pickFrame(frame.id)}
              className={`flex w-[68px] shrink-0 snap-start flex-col items-center gap-0.5 rounded-xl border px-1 pt-1.5 pb-1 text-center transition-colors ${
                isActive
                  ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                  : unlocked
                    ? "border-sky-100 bg-white hover:border-blue-300"
                    : "border-slate-200 bg-slate-50/80 hover:border-amber-300"
              }`}
            >
              <CrewEmblem
                name={crewName}
                color={crewColor}
                avatarUrl={crewAvatarUrl ?? null}
                visualId={frame.id}
                size={38}
                className={unlocked ? "" : "opacity-75"}
              />
              <span
                className={`mt-0.5 w-full truncate text-[10px] leading-tight font-extrabold ${
                  isActive ? "text-blue-700" : unlocked ? "text-slate-800" : "text-slate-400"
                }`}
              >
                {frame.label}
              </span>
              <span
                data-testid={`${testIdPrefix}-status-${frame.id}`}
                className={`w-full truncate text-[9px] leading-tight font-bold ${
                  isSaved ? "text-emerald-600" : unlocked ? "text-slate-400" : "text-amber-600"
                }`}
              >
                {!unlocked ? (
                  <>🔒 잠김</>
                ) : isSaved ? (
                  autoSource ? (
                    "자동"
                  ) : (
                    "적용"
                  )
                ) : isActive ? (
                  "선택"
                ) : (
                  "해금"
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* 잠긴 프리셋 탭 → 해금 조건 + 현재 진행률 안내 (슬라이드 바 바로 아래) */}
      {lockedFrame && lockedProgress ? (
        <UnlockInfoBox
          testId={`${testIdPrefix}-locked-info`}
          closeTestId={`${testIdPrefix}-locked-info-close`}
          progressTestId={`${testIdPrefix}-locked-info-progress`}
          progressTextTestId={`${testIdPrefix}-locked-info-progress-text`}
          title={lockedFrame.label}
          condition={lockedProgress.condition}
          pct={lockedProgress.pct}
          progressText={lockedProgress.progressText}
          barBackground={lockedFrame.ringBackground === "#ffffff" ? undefined : lockedFrame.ringBackground}
          note={`조건을 달성하면 자동으로 열려요. 지금은 미리보기만 됩니다. (${lockedProgress.remainText})`}
          preview={
            <CrewEmblem
              name={crewName}
              color={crewColor}
              avatarUrl={crewAvatarUrl ?? null}
              visualId={lockedFrame.id}
              size={28}
            />
          }
          onClose={() => setLockedId(null)}
        />
      ) : null}

      {error ? (
        <p
          role="alert"
          data-testid={`${testIdPrefix}-error`}
          className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-600"
        >
          {error}
        </p>
      ) : null}
      {savedMsg ? (
        <p
          data-testid={`${testIdPrefix}-msg`}
          className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700"
        >
          {savedMsg}
        </p>
      ) : null}

      <p className="mt-1 text-[9.5px] leading-snug font-semibold text-slate-400">
        잠긴 테두리를 누르면 해금 조건·진행률을 볼 수 있어요(저장되지 않음) · 고르지 않으면 활성 점수 TOP 3 골드 · 목표 달성
        글로우 · 기본 화이트로 자동 표시돼요.
      </p>
    </div>
  );
}
