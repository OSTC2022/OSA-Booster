"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  canvasToStickerPngBlob,
  preloadRunStickerEmblem,
  preloadRunStickerMap,
  renderRunSticker,
} from "@/components/run-sticker-canvas";
import {
  STICKER_ACCENTS,
  STICKER_DEFAULT_ACCENT,
  STICKER_HEIGHT,
  STICKER_TEMPLATES,
  STICKER_TEXT_THEMES,
  STICKER_WIDTH,
  buildStickerViewModel,
  stickerFileName,
  stickerTemplateNotice,
  type StickerAccentId,
  type StickerRunRecord,
  type StickerTextThemeId,
} from "@/lib/run-sticker";

/**
 * 미리보기 체크보드 — CSS 배경일 뿐 실제 저장 PNG(canvas → toBlob)는 항상 완전 투명(α=0)이다.
 *  · 텍스트: 블랙 → 밝은 체크보드(기존)
 *  · 텍스트: 화이트 → 어두운 다크 슬레이트 체크보드 (흰 글자가 밝은 배경에 묻혀 빈 화면처럼 보이지 않게)
 */
function checkerStyle(dark: boolean): React.CSSProperties {
  const base = dark ? "#2f333a" : "#f1f5f9";
  const tile = dark ? "#3b4048" : "#cbd5e1";
  return {
    backgroundColor: base,
    backgroundImage: `linear-gradient(45deg,${tile} 25%,transparent 25%),linear-gradient(-45deg,${tile} 25%,transparent 25%),linear-gradient(45deg,transparent 75%,${tile} 75%),linear-gradient(-45deg,transparent 75%,${tile} 75%)`,
    backgroundSize: "18px 18px",
    backgroundPosition: "0 0,0 9px,9px -9px,-9px 0",
  };
}

const SLIDE_COUNT = STICKER_TEMPLATES.length;

type CarouselSlide = {
  key: string;
  template: (typeof STICKER_TEMPLATES)[number];
  isClone: boolean;
};

/**
 * 무한 순환 캐러셀 — [마지막 복제, 1..N 실제, 첫 복제] N+2장.
 *  · 1번에서 왼쪽(‹ · 오른쪽으로 당기기) → 0번 자리(마지막 복제)를 보여 주고, 스냅이 멈추면 실제 N번으로 순간 이동.
 *  · N번에서 오른쪽(› · 왼쪽으로 밀기) → N+1번 자리(첫 복제)를 보여 주고, 실제 1번으로 순간 이동.
 */
const CAROUSEL_SLIDES: readonly CarouselSlide[] = [
  { key: "clone-last", template: STICKER_TEMPLATES[SLIDE_COUNT - 1], isClone: true },
  ...STICKER_TEMPLATES.map((t) => ({ key: t.id, template: t, isClone: false })),
  { key: "clone-first", template: STICKER_TEMPLATES[0], isClone: true },
];

/** 캐러셀 위치(0=마지막 복제 · 1..N=실제 · N+1=첫 복제) → 템플릿 번호(0..N-1) */
function toLogicalIndex(slidePos: number): number {
  if (slidePos < 1) return SLIDE_COUNT - 1;
  if (slidePos > SLIDE_COUNT) return 0;
  return slidePos - 1;
}

function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * 크루원 투명 PNG 오버레이 스티커 공유 모달 (순수 클라이언트 Canvas · 추가 비용 0)
 *
 *  · 1080×1920(인스타 스토리 9:16) — 실제 저장·복사 PNG 는 완전 투명 배경(α=0).
 *  · 체크보드 미리보기(화이트 텍스트=다크 슬레이트 #2f333a/#3b4048 · 블랙 텍스트=밝은 체크) + 좌우 스와이프 캐러셀 + 하단 점 인디케이터 — 템플릿 11종, 양 끝은 무한 순환(1↔11).
 *  · 「지도 + 기록 카드」는 OpenStreetMap 무료 타일을 비동기 로드해 포스터로 합성(실패 시 자동 폴백 배경).
 *  · 텍스트 테마(화이트/블랙) · 포인트 컬러(블루/오렌지/라임 · 기본 블루).
 *  · 다운로드 · 이미지 클립보드 복사 · Web Share 시트(미지원 시 다운로드 폴백).
 *  · createPortal(document.body) → 스크롤 위치와 무관하게 화면 정중앙 고정.
 */
export function RunStickerModal({
  open,
  record,
  hrMax,
  memberName,
  onClose,
}: {
  open: boolean;
  record: StickerRunRecord | null;
  hrMax?: number | null;
  memberName?: string;
  onClose: () => void;
}) {
  // 캐러셀 위치 — 1..9 이 실제 템플릿, 0·10 는 양 끝 복제 슬라이드 (열릴 때 항상 1번에서 시작)
  const [slidePos, setSlidePos] = useState(1);
  const [theme, setTheme] = useState<StickerTextThemeId>("white");
  const [accent, setAccent] = useState<StickerAccentId>(STICKER_DEFAULT_ACCENT);
  const [busy, setBusy] = useState<null | "download" | "copy" | "share">(null);
  const [message, setMessage] = useState<string | null>(null);
  // 크루원 엠블럼 이미지가 로드되면 다시 그려 미리보기에도 엠블럼이 들어간다
  const [emblemVersion, setEmblemVersion] = useState(0);
  const emblemReadyRef = useRef(false);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const canvasRefs = useRef<Array<HTMLCanvasElement | null>>([]);
  const slidePosRef = useRef(1);
  const pendingTargetRef = useRef<number | null>(null);
  const wrapTimerRef = useRef<number | null>(null);
  const index = toLogicalIndex(slidePos);

  // 모달은 부모가 key(기록 id)로 다시 마운트하므로 열릴 때마다 첫 템플릿부터 시작한다
  // (열림 상태에서 setState 하는 effect 없이 초기화)

  // Esc 닫기 + 배경 스크롤 잠금
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  const vm = useMemo(
    () => (record ? buildStickerViewModel(record, { hrMax: hrMax ?? 175 }) : null),
    [record, hrMax],
  );

  // 활성 템플릿 ±1 슬라이드 + 복제에서 실제로 넘어갈 자리만 그린다 (9장 전체 렌더 부담 최소화)
  useEffect(() => {
    if (!open || !record) return;
    const logical = toLogicalIndex(slidePos);
    const targets = new Set<number>([slidePos - 1, slidePos, slidePos + 1, logical + 1]);
    let cancelled = false;
    for (const i of targets) {
      if (i < 0 || i > SLIDE_COUNT + 1) continue;
      const canvas = canvasRefs.current[i];
      if (!canvas) continue;
      const opts = {
        template: CAROUSEL_SLIDES[i].template.id,
        theme,
        accent,
        record,
        hrMax: hrMax ?? 175,
      };
      renderRunSticker(canvas, opts);
      // 지도 포스터는 타일 로드가 끝나면 다시 그려 지도 위에 코스를 합성한다 (실패 타일은 폴백 배경)
      if (opts.template === "mapPoster") {
        void preloadRunStickerMap(opts).then(() => {
          if (!cancelled) renderRunSticker(canvas, opts);
        });
      }
    }
    if (!emblemReadyRef.current) {
      void preloadRunStickerEmblem().then(() => {
        emblemReadyRef.current = true;
        if (!cancelled) setEmblemVersion((v) => v + 1);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [open, record, slidePos, theme, accent, hrMax, emblemVersion]);

  // 열릴 때 0번(마지막 복제)이 아니라 실제 1번 슬라이드에 맞춰 시작
  useEffect(() => {
    if (!open) return;
    slidePosRef.current = 1;
    pendingTargetRef.current = null;
    const align = () => {
      const el = scrollerRef.current;
      if (el && el.clientWidth > 0) el.scrollLeft = el.clientWidth;
    };
    align();
    const raf = window.requestAnimationFrame(align);
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  // 창 너비가 바뀌면 현재 슬라이드 위치를 유지하도록 다시 맞춘다
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      const el = scrollerRef.current;
      if (el && el.clientWidth > 0) el.scrollLeft = slidePosRef.current * el.clientWidth;
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (wrapTimerRef.current != null) window.clearTimeout(wrapTimerRef.current);
    };
  }, [open]);

  // 버튼·점 이동 — 중간 스크롤 값이 점·템플릿 이름을 깜빡이지 않게 목표에 닿기 전에는 무시한다
  const scrollToPos = useCallback((pos: number, smooth: boolean) => {
    const el = scrollerRef.current;
    if (!el || el.clientWidth <= 0) return;
    slidePosRef.current = pos;
    setSlidePos(pos);
    if (!smooth) {
      pendingTargetRef.current = null;
      el.scrollLeft = pos * el.clientWidth;
      return;
    }
    pendingTargetRef.current = pos;
    if (typeof el.scrollTo === "function") el.scrollTo({ left: pos * el.clientWidth, behavior: "smooth" });
    else el.scrollLeft = pos * el.clientWidth;
    window.setTimeout(() => {
      if (pendingTargetRef.current === pos) pendingTargetRef.current = null;
    }, 900);
  }, []);

  // 양 끝 복제 슬라이드(0=마지막 복제 · 9=첫 복제)에서 멈추면 소리 없이 진짜 슬라이드로 순간 이동
  const snapToReal = useCallback((pos: number) => {
    const el = scrollerRef.current;
    if (!el || el.clientWidth <= 0) return;
    if (pos !== 0 && pos !== SLIDE_COUNT + 1) return;
    const real = pos === 0 ? SLIDE_COUNT : 1;
    pendingTargetRef.current = null;
    el.scrollLeft = real * el.clientWidth;
    slidePosRef.current = real;
    setSlidePos(real);
  }, []);

  const onScroll = useCallback(() => {
    const el = scrollerRef.current;
    if (!el || el.clientWidth <= 0) return;
    const pos = Math.max(0, Math.min(SLIDE_COUNT + 1, Math.round(el.scrollLeft / el.clientWidth)));
    if (pendingTargetRef.current != null && pos !== pendingTargetRef.current) return;
    pendingTargetRef.current = null;
    slidePosRef.current = pos;
    setSlidePos((prev) => (prev === pos ? prev : pos));
    if (wrapTimerRef.current != null) window.clearTimeout(wrapTimerRef.current);
    if (pos === 0 || pos === SLIDE_COUNT + 1) {
      // 터치 드래그 중에는 건드리지 않고, 스냅이 멈춘 뒤에만 복제 → 실제 슬라이드로 순간 이동
      wrapTimerRef.current = window.setTimeout(() => {
        const e2 = scrollerRef.current;
        if (!e2 || e2.clientWidth <= 0) return;
        if (Math.round(e2.scrollLeft / e2.clientWidth) !== pos) return;
        snapToReal(pos);
      }, 150);
    }
  }, [snapToReal]);

  // 사용자가 직접 드래그를 시작하면 진행 중이던 프로그램 이동·복제 정리 예약을 물린다
  const onCarouselInteract = useCallback(() => {
    if (wrapTimerRef.current != null) {
      window.clearTimeout(wrapTimerRef.current);
      wrapTimerRef.current = null;
    }
    pendingTargetRef.current = null;
  }, []);

  /** 복제 자리(0·9)에 머무는 중이면 먼저 실제 자리로 조용히 옮기고 그 위치를 돌려준다 */
  const settleClone = useCallback((): number => {
    const cur = slidePosRef.current;
    if (cur >= 1 && cur <= SLIDE_COUNT) return cur;
    const real = cur < 1 ? SLIDE_COUNT : 1;
    const el = scrollerRef.current;
    if (el && el.clientWidth > 0) el.scrollLeft = real * el.clientWidth;
    slidePosRef.current = real;
    setSlidePos(real);
    return real;
  }, []);

  const goTo = useCallback(
    (next: number) => {
      const target = Math.max(0, Math.min(SLIDE_COUNT - 1, next));
      setMessage(null);
      const cur = settleClone();
      // 현재 위치에서 가장 가까운 자리로 — 1 ↔ 8 도 옆의 복제 슬라이드를 거쳐 한 칸만 넘는다
      const candidates = [target + 1];
      if (target === SLIDE_COUNT - 1) candidates.push(0);
      if (target === 0) candidates.push(SLIDE_COUNT + 1);
      let best = candidates[0];
      for (const c of candidates) {
        if (Math.abs(c - cur) < Math.abs(best - cur)) best = c;
      }
      scrollToPos(best, true);
    },
    [scrollToPos, settleClone],
  );

  const goStep = useCallback(
    (dir: -1 | 1) => {
      setMessage(null);
      const cur = settleClone();
      const target = Math.max(0, Math.min(SLIDE_COUNT + 1, cur + dir));
      scrollToPos(target, true);
    },
    [scrollToPos, settleClone],
  );

  const buildBlob = useCallback(async (): Promise<{ blob: Blob; fileName: string } | null> => {
    if (!record) return null;
    const canvas = canvasRefs.current[index + 1];
    if (!canvas) return null;
    // 화면에 덜 그려진 슬라이드여도 내보내기 직전에 현재 옵션으로 한 번 더 그린다
    // 엠블럼 이미지가 아직 안 왔으면 로드를 기다린 뒤 그려서 다운로드 PNG 에 엠블럼이 빠지지 않게 한다
    await preloadRunStickerEmblem();
    emblemReadyRef.current = true;
    const opts = {
      template: STICKER_TEMPLATES[index].id,
      theme,
      accent,
      record,
      hrMax: hrMax ?? 175,
    };
    renderRunSticker(canvas, opts);
    // 지도 포스터는 타일이 모두 로드된 뒤 다시 그려서 지도까지 담아 저장한다
    if (opts.template === "mapPoster") {
      await preloadRunStickerMap(opts);
      renderRunSticker(canvas, opts);
    }
    const blob = await canvasToStickerPngBlob(canvas);
    return { blob, fileName: stickerFileName(record.dateKey) };
  }, [record, index, theme, accent, hrMax]);

  async function onDownload() {
    if (busy) return;
    setBusy("download");
    setMessage(null);
    try {
      const out = await buildBlob();
      if (!out) throw new Error("no canvas");
      triggerDownload(out.blob, out.fileName);
      setMessage(
        STICKER_TEMPLATES[index].id === "mapPoster"
          ? `지도 포스터 PNG 를 저장했어요 (${STICKER_WIDTH}×${STICKER_HEIGHT} · ${out.fileName})`
          : `투명 PNG 를 저장했어요 (${STICKER_WIDTH}×${STICKER_HEIGHT} · ${out.fileName})`,
      );
    } catch {
      setMessage("이미지 저장에 실패했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(null);
    }
  }

  async function onCopy() {
    if (busy) return;
    setBusy("copy");
    setMessage(null);
    try {
      const out = await buildBlob();
      if (!out) throw new Error("no canvas");
      const ClipboardItemCtor = typeof window !== "undefined" ? window.ClipboardItem : undefined;
      if (!ClipboardItemCtor || !navigator.clipboard?.write) {
        setMessage("이 브라우저는 이미지 복사가 지원되지 않아요. 다운로드를 이용해 주세요.");
        return;
      }
      await navigator.clipboard.write([new ClipboardItemCtor({ "image/png": out.blob })]);
      setMessage("이미지를 클립보드에 복사했어요. 카톡·인스타에 붙여넣어 보세요.");
    } catch {
      setMessage("이 브라우저는 이미지 복사가 지원되지 않아요. 다운로드를 이용해 주세요.");
    } finally {
      setBusy(null);
    }
  }

  async function onShare() {
    if (busy) return;
    setBusy("share");
    setMessage(null);
    try {
      const out = await buildBlob();
      if (!out) throw new Error("no canvas");
      const file = new File([out.blob], out.fileName, { type: "image/png" });
      const canShareFiles =
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] });
      if (canShareFiles) {
        try {
          await navigator.share({
            files: [file],
            title: "CrewOne 러닝 스티커",
            text: memberName
              ? `${memberName} · ${vm?.distanceText ?? ""} 러닝 스티커`
              : `CrewOne ${vm?.distanceText ?? ""} 러닝 스티커`,
          });
          setMessage("공유 창을 열었어요. 인스타 스토리·카톡으로 바로 보내 보세요.");
          return;
        } catch (err) {
          if ((err as Error)?.name === "AbortError") return;
          // 공유 실패 → 아래 다운로드 폴백
        }
      }
      triggerDownload(out.blob, out.fileName);
      setMessage("이 기기에서는 공유 API를 지원하지 않아 PNG 로 저장했어요.");
    } catch {
      setMessage("공유용 이미지를 만들지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(null);
    }
  }

  if (!open || !record || !vm) return null;
  if (typeof document === "undefined") return null;

  const active = STICKER_TEMPLATES[index];
  const notice = stickerTemplateNotice(active.id, vm);
  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
      data-testid="run-sticker-modal"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="러닝 스티커 공유"
        data-testid="run-sticker-dialog"
        className="max-h-[95vh] w-full max-w-[420px] overflow-y-auto rounded-3xl bg-white p-3.5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[16px] leading-tight font-extrabold tracking-tight text-slate-900">
              📸 스티커 공유
            </h2>
            <p className="mt-0.5 text-[11px] leading-snug font-semibold text-slate-500">
              사진 위에 얹는 투명 스티커 · 실제 지도 포스터 — 좌우로 넘겨 템플릿 {SLIDE_COUNT}종을 골라요
            </p>
          </div>
          <button
            type="button"
            data-testid="run-sticker-close"
            aria-label="닫기"
            className="shrink-0 rounded-xl px-2.5 py-1 text-[20px] leading-none text-slate-500 hover:bg-sky-50 hover:text-blue-700"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {/* 체크보드 미리보기 + 좌우 스와이프 캐러셀 */}
        <div className="relative mt-2.5">
          <div
            ref={scrollerRef}
            onScroll={onScroll}
            onTouchStart={onCarouselInteract}
            onPointerDown={onCarouselInteract}
            data-testid="sticker-carousel"
            className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-2xl"
          >
            {CAROUSEL_SLIDES.map((s, i) => {
              const t = s.template;
              return (
                <div
                  key={`${s.key}-${i}`}
                  data-testid={s.isClone ? `sticker-clone-slide-${t.id}` : `sticker-slide-${t.id}`}
                  className="w-full shrink-0 snap-center px-0.5"
                >
                  <div
                    className="relative mx-auto aspect-[9/16] w-full max-w-[282px] overflow-hidden rounded-2xl ring-1 ring-slate-200"
                    style={checkerStyle(theme === "white")}
                    data-preview-bg={theme === "white" ? "dark" : "light"}
                    data-testid={s.isClone ? `sticker-clone-preview-${t.id}` : `sticker-preview-${t.id}`}
                  >
                    <canvas
                      ref={(el) => {
                        canvasRefs.current[i] = el;
                      }}
                      width={STICKER_WIDTH}
                      height={STICKER_HEIGHT}
                      className="block h-full w-full"
                      data-testid={s.isClone ? `sticker-clone-canvas-${t.id}` : `sticker-canvas-${t.id}`}
                      aria-label={`${t.name} 투명 스티커 미리보기`}
                      aria-hidden={s.isClone ? true : undefined}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            data-testid="sticker-prev"
            aria-label="이전 템플릿"
            onClick={() => goStep(-1)}
            className="absolute top-1/2 left-0.5 -translate-y-1/2 rounded-full border border-sky-100 bg-white/90 px-2 py-1 text-[16px] leading-none font-bold text-blue-700 shadow-sm"
          >
            ‹
          </button>
          <button
            type="button"
            data-testid="sticker-next"
            aria-label="다음 템플릿"
            onClick={() => goStep(1)}
            className="absolute top-1/2 right-0.5 -translate-y-1/2 rounded-full border border-sky-100 bg-white/90 px-2 py-1 text-[16px] leading-none font-bold text-blue-700 shadow-sm"
          >
            ›
          </button>
        </div>

        {/* 하단 점 인디케이터 ●○○○○○○○○ */}
        <div className="mt-2 flex items-center justify-center gap-1.5" data-testid="sticker-dots">
          {STICKER_TEMPLATES.map((t, i) => (
            <button
              key={t.id}
              type="button"
              data-testid={`sticker-dot-${i}`}
              aria-label={`${i + 1}번 템플릿 · ${t.name}`}
              aria-current={i === index ? "true" : undefined}
              onClick={() => goTo(i)}
              className={`h-2.5 rounded-full transition-all ${
                i === index ? "w-5 bg-blue-600" : "w-2.5 bg-slate-300 hover:bg-slate-400"
              }`}
            />
          ))}
        </div>

        <div className="mt-1.5 text-center">
          <div className="text-[12.5px] font-extrabold text-slate-800" data-testid="sticker-template-name">
            {index + 1}/{SLIDE_COUNT} · {active.name}
          </div>
          <div className="text-[11px] font-semibold text-slate-500">{active.sub}</div>
          {notice ? (
            <p
              data-testid="sticker-empty-notice"
              className="mt-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-snug font-bold text-amber-800"
            >
              {notice}
            </p>
          ) : null}
        </div>

        {/* 스타일 토글 — 텍스트 테마 */}
        <div className="mt-2.5 flex items-center gap-2">
          <span className="w-[44px] shrink-0 text-[11px] font-extrabold text-slate-700">텍스트</span>
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5">
            {STICKER_TEXT_THEMES.map((t) => {
              const on = theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`sticker-theme-${t.id}`}
                  aria-pressed={on}
                  title={t.hint}
                  onClick={() => {
                    setTheme(t.id);
                    setMessage(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-[12px] font-extrabold transition-colors ${
                    on
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-600 hover:border-blue-200"
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-full border ${
                      t.id === "white" ? "border-slate-300 bg-white" : "border-slate-800 bg-slate-900"
                    }`}
                  />
                  {t.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* 스타일 토글 — 포인트 컬러 */}
        <div className="mt-1.5 flex items-center gap-2">
          <span className="w-[44px] shrink-0 text-[11px] font-extrabold text-slate-700">포인트</span>
          <div className="grid min-w-0 flex-1 grid-cols-3 gap-1.5">
            {STICKER_ACCENTS.map((a) => {
              const on = accent === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  data-testid={`sticker-accent-${a.id}`}
                  aria-pressed={on}
                  onClick={() => {
                    setAccent(a.id);
                    setMessage(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-[12px] font-extrabold transition-colors ${
                    on
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-600 hover:border-blue-200"
                  }`}
                >
                  <span
                    className="inline-block h-3 w-3 rounded-full ring-1 ring-black/10"
                    style={{ backgroundColor: a.color }}
                  />
                  {a.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* 액션 3종 */}
        <div className="mt-3 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            data-testid="sticker-download"
            disabled={busy != null}
            onClick={onDownload}
            className="rounded-xl bg-blue-600 px-2 py-2 text-[12px] font-extrabold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            {busy === "download" ? "저장 중…" : "⬇ 다운로드"}
          </button>
          <button
            type="button"
            data-testid="sticker-copy"
            disabled={busy != null}
            onClick={onCopy}
            className="rounded-xl border border-sky-200 bg-white px-2 py-2 text-[12px] font-extrabold text-blue-700 shadow-sm transition-colors hover:bg-blue-50 disabled:opacity-50"
          >
            {busy === "copy" ? "복사 중…" : "📋 복사"}
          </button>
          <button
            type="button"
            data-testid="sticker-share"
            disabled={busy != null}
            onClick={onShare}
            className="rounded-xl border border-sky-200 bg-white px-2 py-2 text-[12px] font-extrabold text-blue-700 shadow-sm transition-colors hover:bg-blue-50 disabled:opacity-50"
          >
            {busy === "share" ? "여는 중…" : "📤 공유하기"}
          </button>
        </div>

        <p
          data-testid="sticker-message"
          aria-live="polite"
          className="mt-2 min-h-[15px] text-center text-[11px] leading-snug font-bold text-blue-700"
        >
          {message}
        </p>
        <p className="mt-1 text-center text-[10.5px] font-semibold text-slate-400">
          {active.id === "mapPoster" ? "지도 포스터 PNG" : "완전 투명 PNG"} · {STICKER_WIDTH}×{STICKER_HEIGHT} ·{" "}
          {stickerFileName(record.dateKey)}
        </p>
      </div>
    </div>,
    document.body,
  );
}
