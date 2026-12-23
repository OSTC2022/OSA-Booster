"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";

/** SSR(서버 컴포넌트 HTML)에서 경고 없이 쓰기 위한 layout effect 별칭 */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** 크루방 상단 탭 · 게시판 카테고리 칩 공통 규격 — 높이·패딩·폰트 크기를 하나로 통일 */
export const H_CHIP_CLASS =
  "inline-flex h-9 shrink-0 snap-start items-center justify-center gap-1 whitespace-nowrap rounded-xl border px-3.5 text-[12.5px] font-bold leading-none transition-[color,background-color,border-color,transform] duration-150 ease-out active:scale-[0.98]";
/** 크루방 상단 탭 전용 컴팩트 칩 — PC(1280·1440)에서 크루 전환·모든 탭·크루 관리·순서 편집까지 한 줄에 다 들어가게 */
export const H_CHIP_CLASS_COMPACT =
  "inline-flex h-9 shrink-0 snap-start items-center justify-center gap-1 whitespace-nowrap rounded-xl border px-2.5 text-[12px] font-bold leading-none transition-[color,background-color,border-color,transform] duration-150 ease-out active:scale-[0.98]";
export const H_CHIP_ACTIVE = "border-blue-500 bg-blue-50 text-blue-700";
export const H_CHIP_IDLE = "border-sky-100 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50";
/** 슬라이딩 활성 표시(indicator) 모드 — 활성 칩 자체는 배경·테두리를 비우고, 파란 배경·테두리는 따라오는 표시가 맡는다 */
const H_CHIP_ACTIVE_ON_INDICATOR = "border-transparent bg-transparent text-blue-700";

export type HChipItem = {
  key: string;
  href: string;
  label: string;
  active?: boolean;
  testId?: string;
  /** 비활성 칩 색상 오버라이드 (미지정 시 H_CHIP_IDLE) — 예: `⚙️ 크루 관리` 탭 */
  className?: string;
  /** next/link prefetch 여부 (기본 true) */
  prefetch?: boolean;
};

/**
 * 가로 칩 스트립의 마지막 스크롤 위치 — 라우트가 바뀌며 컴포넌트가 새로 마운트돼도
 * 탭 줄이 맨 왼쪽으로 튀었다가 다시 굴러가지 않도록 이어서 복원한다(탭 줄 고정).
 */
const stripScrollMemory = new Map<string, number>();

/** 활성 표시가 칩 사이를 미끄러지듯 이동하는 시간 */
const PILL_TRANSITION =
  "left 200ms cubic-bezier(0.22, 1, 0.36, 1), top 200ms cubic-bezier(0.22, 1, 0.36, 1), width 200ms cubic-bezier(0.22, 1, 0.36, 1), height 200ms cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * 가로 슬라이드 칩 스트립 (모바일 390px에서도 절대 줄바꿈 없음)
 *  · flex-nowrap + overflow-x-auto + no-scrollbar (snap 없음 — 탭을 눌렀을 때 스크롤이 튀지 않게)
 *  · 활성 칩이 이미 화면 안에 보이면 가로 스크롤을 건드리지 않는다 — 탭 줄이 제자리에 고정된다
 *  · 활성 칩이 화면 밖일 때만(첫 진입·깊은 링크·가로로 접혀 있을 때) 최소 거리만 움직여 보이게 한다
 *  · 첫 마운트에서는 애니메이션 없이(instant) 제자리에 배치해 화면이 흔들리지 않는다
 *  · indicator: 활성 배경·테두리가 칩 사이를 부드럽게 따라오는 슬라이딩 표시(크루방 상단 탭 전용)
 *  · rememberScrollKey: 라우트 전환으로 다시 마운트돼도 마지막 가로 스크롤 위치 복원
 *  · twoRow: 2줄 가로 슬라이드(grid-rows-2 grid-flow-col) — 위에서 아래로 채우고 열 단위로 가로 스크롤
 *  · leading: 탭 그리드(2줄 모드에서는 같은 grid) 앞에 들어가는 칩들 — 예: 크루 전환 칩(display:contents 라 각각 셀이 된다)
 *  · trailing: 오른쪽 끝 고정 영역(ml-auto) — 자리가 남으면 맨 오른쪽, 넘치면 칩 뒤에 붙어 스크롤된다
 */
export function HChipStrip({
  items,
  ariaLabel,
  testId,
  leading,
  trailing,
  compact = false,
  twoRow = false,
  className = "",
  indicator = false,
  rememberScrollKey,
  onItemSelect,
}: {
  items: HChipItem[];
  ariaLabel: string;
  testId?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  /** 컴팩트 칩 규격(H_CHIP_CLASS_COMPACT)과 좁은 간격(gap-1) — 크루방 상단 탭에서만 사용 */
  compact?: boolean;
  /** 2줄 가로 슬라이드 모드 */
  twoRow?: boolean;
  className?: string;
  /** 활성 표시(파란 배경·테두리)를 칩 위를 따라 미끄러지는 별도 레이어로 그린다 */
  indicator?: boolean;
  /** 지정하면 마운트 시 이 키로 기억해 둔 가로 스크롤 위치를 애니메이션 없이 복원한다 */
  rememberScrollKey?: string;
  /** 칩을 누른 순간(이동 완료 전) 호출 — 활성 표시를 즉시 옮기는 낙관적(optimistic) 피드백용 */
  onItemSelect?: (key: string) => void;
}) {
  const chipClass = compact ? H_CHIP_CLASS_COMPACT : H_CHIP_CLASS;
  const gapClass = compact ? "gap-1" : "gap-1.5";
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [showFade, setShowFade] = useState(false);
  const activeKey = items.find((i) => i.active)?.key ?? null;
  const orderSig = items.map((i) => i.key).join(",");
  const layoutSig = `${orderSig}|${twoRow ? "2" : "1"}`;

  // 슬라이딩 활성 표시 위치 (스크롤러 콘텐츠 좌표계 — 스크롤해도 칩과 함께 움직인다)
  const [pill, setPill] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [pillAnimate, setPillAnimate] = useState(false);

  const firstLayoutRef = useRef(true);
  const lastActiveRef = useRef<string | null>(activeKey);
  const lastLayoutSigRef = useRef(layoutSig);

  const updateFade = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setShowFade(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
  }, []);

  const rememberScroll = useCallback(() => {
    if (!rememberScrollKey) return;
    const el = scrollerRef.current;
    if (el) stripScrollMemory.set(rememberScrollKey, el.scrollLeft);
  }, [rememberScrollKey]);

  const preferredBehavior = useCallback((): ScrollBehavior => {
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    } catch {
      return "auto";
    }
  }, []);

  /** 활성 칩이 가로로 완전히 보이면 아무것도 하지 않고, 가려졌을 때만 꼭 필요한 만큼만 움직인다 */
  const revealActive = useCallback((behavior: ScrollBehavior) => {
    const el = scrollerRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>('[data-chip-active="true"]');
    if (!activeEl) return;
    const pad = 8;
    const left = activeEl.offsetLeft;
    const right = left + activeEl.offsetWidth;
    const viewLeft = el.scrollLeft;
    const viewRight = viewLeft + el.clientWidth;
    if (left >= viewLeft + pad && right <= viewRight - pad) return; // 이미 보인다 — 스크롤하지 않음
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    let target: number;
    if (left < viewLeft + pad) target = left - pad;
    else if (right > viewRight - pad) target = right - el.clientWidth + pad;
    else target = viewLeft;
    target = Math.max(0, Math.min(max, Math.round(target)));
    if (Math.abs(el.scrollLeft - target) > 1) el.scrollTo({ left: target, behavior });
  }, []);

  const syncPill = useCallback(() => {
    if (!indicator) return;
    const el = scrollerRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>('[data-chip-active="true"]');
    if (!activeEl) {
      setPill(null);
      return;
    }
    setPill({
      left: activeEl.offsetLeft,
      top: activeEl.offsetTop,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
    });
  }, [indicator]);

  /* ── 마운트·탭 변경·줄 변경·순서 변경 때 가로 위치와 활성 표시 정렬 ── */
  useIsoLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    if (firstLayoutRef.current) {
      firstLayoutRef.current = false;
      lastActiveRef.current = activeKey;
      lastLayoutSigRef.current = layoutSig;
      // 1) 이전 화면의 가로 스크롤 위치가 있으면 애니메이션 없이 그대로 복원 — 탭 줄이 제자리에 머문다
      const saved = rememberScrollKey ? stripScrollMemory.get(rememberScrollKey) : undefined;
      if (typeof saved === "number") {
        const max = Math.max(0, el.scrollWidth - el.clientWidth);
        el.scrollLeft = Math.max(0, Math.min(saved, max));
        // 다른 경로에서 바로 들어와 활성 칩이 가려졌다면 애니메이션 없이 보이게만 맞춘다
        revealActive("auto");
      } else if (indicator) {
        // 2) 첫 진입·새로고침: 활성 칩이 가운데 오도록 애니메이션 없이 즉시 배치(뒤늦게 굴러오는 움직임 없음)
        const activeEl = el.querySelector<HTMLElement>('[data-chip-active="true"]');
        if (activeEl) {
          const max = Math.max(0, el.scrollWidth - el.clientWidth);
          const target = activeEl.offsetLeft - (el.clientWidth - activeEl.offsetWidth) / 2;
          el.scrollLeft = Math.max(0, Math.min(max, Math.round(target)));
        }
      } else {
        revealActive("auto");
      }
      updateFade();
      syncPill();
      return;
    }

    const activeChanged = lastActiveRef.current !== activeKey;
    const layoutChanged = lastLayoutSigRef.current !== layoutSig;
    lastActiveRef.current = activeKey;
    lastLayoutSigRef.current = layoutSig;

    if (layoutChanged) {
      // 1줄↔2줄 전환·탭 순서 변경: 활성 칩이 화면 밖으로 밀렸을 때만 애니메이션 없이 보정
      const activeEl = el.querySelector<HTMLElement>('[data-chip-active="true"]');
      if (activeEl) {
        const left = activeEl.offsetLeft;
        const right = left + activeEl.offsetWidth;
        if (left < el.scrollLeft || right > el.scrollLeft + el.clientWidth) {
          const max = Math.max(0, el.scrollWidth - el.clientWidth);
          const target = left - (el.clientWidth - activeEl.offsetWidth) / 2;
          el.scrollLeft = Math.max(0, Math.min(max, Math.round(target)));
        }
      }
      updateFade();
    } else if (activeChanged) {
      // 탭을 눌러 활성 탭이 바뀐 경우: 이미 보이는 칩이면 가로 스크롤을 건드리지 않는다(메뉴가 흔들리지 않게).
      // 가려진 칩일 때만 부드럽게 최소 거리로 따라간다.
      revealActive(preferredBehavior());
    }
    syncPill();
  }, [activeKey, layoutSig, indicator, rememberScrollKey, revealActive, updateFade, syncPill, preferredBehavior]);

  /* ── 첫 배치가 끝난 다음 프레임부터 활성 표시 이동에만 transition 을 켠다(첫 등장은 애니메이션 없음) ── */
  useEffect(() => {
    if (!indicator) return;
    const id = window.requestAnimationFrame(() => setPillAnimate(true));
    return () => window.cancelAnimationFrame(id);
  }, [indicator]);

  /* ── 크기 변화(폰트 로드·라벨 변경·리사이즈) 때 페이드 힌트와 활성 표시 위치 보정 ── */
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        updateFade();
        syncPill();
      });
      ro.observe(el);
      const activeEl = el.querySelector<HTMLElement>('[data-chip-active="true"]');
      if (activeEl) ro.observe(activeEl);
    }
    window.addEventListener("resize", updateFade);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateFade);
    };
  }, [updateFade, syncPill, activeKey, layoutSig]);

  const fadeStyle: CSSProperties | undefined = showFade
    ? {
        maskImage: "linear-gradient(to right, #000 88%, transparent 100%)",
        WebkitMaskImage: "linear-gradient(to right, #000 88%, transparent 100%)",
      }
    : undefined;

  const pillStyle: CSSProperties | undefined = pill
    ? {
        left: `${pill.left}px`,
        top: `${pill.top}px`,
        width: `${pill.width}px`,
        height: `${pill.height}px`,
        transition: pillAnimate ? PILL_TRANSITION : "none",
      }
    : undefined;

  // 서버 렌더 HTML에서는 측정 전이므로 활성 칩 자체가 배경·테두리를 갖고,
  // 하이드레이션 직후(첫 페인트 전 layout effect)부터 따라오는 표시(pill)가 그 자리를 대신한다.
  const showPill = indicator && pill !== null;

  const chips = items.map((item) => (
    <Link
      key={item.key}
      href={item.href}
      prefetch={item.prefetch ?? true}
      aria-current={item.active ? "page" : undefined}
      data-testid={item.testId}
      data-chip-key={item.key}
      data-chip-active={item.active ? "true" : "false"}
      onClick={() => onItemSelect?.(item.key)}
      className={`${chipClass} ${indicator ? "relative z-10" : ""} ${
        item.active
          ? showPill
            ? H_CHIP_ACTIVE_ON_INDICATOR
            : H_CHIP_ACTIVE
          : (item.className ?? H_CHIP_IDLE)
      }`}
    >
      {item.label}
    </Link>
  ));

  return (
    <div className={`relative min-w-0 ${className}`} data-testid={testId} data-two-row={twoRow ? "true" : "false"}>
      <div
        ref={scrollerRef}
        onScroll={() => {
          updateFade();
          rememberScroll();
        }}
        role="navigation"
        aria-label={ariaLabel}
        data-testid={testId ? `${testId}-scroller` : undefined}
        style={fadeStyle}
        className={`no-scrollbar relative flex flex-nowrap items-center ${gapClass} overflow-x-auto px-0.5 py-0.5 pb-1`}
      >
        {showPill ? (
          <span
            aria-hidden="true"
            data-testid={testId ? `${testId}-active-indicator` : undefined}
            className="pointer-events-none absolute left-0 top-0 z-0 rounded-xl border border-blue-500 bg-blue-50"
            style={pillStyle}
          />
        ) : null}
        {twoRow ? (
          <div
            data-testid={testId ? `${testId}-rows2` : undefined}
            className={`grid shrink-0 grow-0 auto-cols-max grid-flow-col grid-rows-2 ${gapClass}`}
          >
            {leading}
            {chips}
          </div>
        ) : (
          <>
            {leading}
            {chips}
          </>
        )}
        {trailing ? <div className="relative z-10 ml-auto flex shrink-0 items-center gap-1 pl-1">{trailing}</div> : null}
      </div>
    </div>
  );
}
