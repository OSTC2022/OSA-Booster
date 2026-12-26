"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  canvasToCertPngBlob,
  preloadCertEmblem,
  renderRaceCertificate,
} from "@/components/race-certificate-canvas";
import {
  CERT_DEFAULT_THEME,
  CERT_EVENTS,
  CERT_FORMATS,
  CERT_SAMPLE,
  CERT_THEMES,
  buildCertViewModel,
  calcCertPaceSeconds,
  certCustomEvent,
  certEventById,
  certEventFromDistanceKm,
  certFileName,
  certFormatById,
  certRankingHref,
  formatCertPace,
  parseCertTime,
  projectCertCourse,
  type CertFormatId,
  type CertThemeId,
} from "@/lib/race-certificate";

/**
 * 미리보기 체크보드 — CSS 배경일 뿐 실제 저장 PNG(canvas → toBlob)는 항상 완전 투명(α=0)이다.
 *  · 스티커 잉크가 화이트 → 다크 슬레이트 체크보드 (흰 글자가 밝은 배경에 묻히지 않게)
 *  · 스티커 잉크가 블랙 → 밝은 체크보드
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

export type RaceCertificatePrefill = {
  raceName?: string;
  dateKey?: string;
  eventId?: string;
  /** 대회 거리(km) — 프리셋(FULL/HALF/10K/5K/ULTRA)에 없으면 직접입력 칩이 생긴다 */
  eventKm?: number;
  finishTime?: string;
  runnerName?: string;
  bibNumber?: string;
  crewName?: string;
  /** 대회 코스 GPX — [[lat, lng, km], ...] (있으면 코스 라인 토글 활성) */
  courseGpx?: unknown;
  /** 모달 상단에 보여 줄 맥락 한 줄 (예: 대회명 · 날짜) */
  contextLabel?: string;
};

function resolveInitialEvent(prefill?: RaceCertificatePrefill): { id: string; customKm: number | null } {
  const km = Number(prefill?.eventKm ?? 0);
  if (Number.isFinite(km) && km > 0) {
    const preset = certEventFromDistanceKm(km);
    if (preset) return { id: preset.id, customKm: null };
    return { id: "custom", customKm: Math.round(km * 100) / 100 };
  }
  const id = String(prefill?.eventId ?? "");
  if (CERT_EVENTS.some((e) => e.id === id)) return { id, customKm: null };
  return { id: "full", customKm: null };
}

/**
 * 크루원 완주 기록증 카드 만들기 모달 — 인스타 자랑용 감성 디지털 기록증 (순수 클라이언트 Canvas · 비용 0)
 *
 *  · 3포맷: 9:16 STORY(1080×1920) · 4:5 FEED(1080×1350) · STICKER(투명 PNG 1080×1920 · α=0)
 *  · 5테마: 블루(기본) · 화이트 · 블랙 · 오렌지 · 라임
 *  · 비로그인도 직접 입력으로 체험 가능 — 대회명·종목·완주 기록만 있으면 기록증이 완성된다.
 *  · 평균 페이스 자동 계산 · 대회 GPX 코스 라인 삽입(선택) · PNG 저장 · Web Share · 공식랭킹 인증 1탭.
 *  · createPortal(document.body) → 스크롤 위치와 무관하게 화면 정중앙 고정.
 */
export function RaceCertificateModal({
  open,
  onClose,
  prefill,
}: {
  open: boolean;
  onClose: () => void;
  prefill?: RaceCertificatePrefill;
}) {
  const initialEvent = useMemo(() => resolveInitialEvent(prefill), [prefill]);
  const coursePoints = useMemo(() => projectCertCourse(prefill?.courseGpx ?? null), [prefill]);

  const [format, setFormat] = useState<CertFormatId>("story");
  const [theme, setTheme] = useState<CertThemeId>(CERT_DEFAULT_THEME);
  const [raceName, setRaceName] = useState(prefill?.raceName ?? "");
  const [eventId, setEventId] = useState(initialEvent.id);
  const [customKm] = useState<number | null>(initialEvent.customKm);
  const [time, setTime] = useState(prefill?.finishTime ?? "");
  const [dateKey, setDateKey] = useState(prefill?.dateKey ?? "");
  const [runnerName, setRunnerName] = useState(prefill?.runnerName ?? "");
  const [bibNumber, setBibNumber] = useState(prefill?.bibNumber ?? "");
  const [crewName, setCrewName] = useState(prefill?.crewName ?? "");
  const [useCourse, setUseCourse] = useState(coursePoints.length >= 2);

  const [busy, setBusy] = useState<null | "download" | "share">(null);
  const [message, setMessage] = useState<string | null>(null);
  const [emblemTick, setEmblemTick] = useState(0);
  const emblemReadyRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const eventOptions = useMemo(() => {
    const list = [...CERT_EVENTS];
    if (customKm != null && !certEventFromDistanceKm(customKm)) list.push(certCustomEvent(customKm));
    return list;
  }, [customKm]);
  const eventDef = eventOptions.find((e) => e.id === eventId) ?? certEventById("full");

  const fmt = certFormatById(format);
  const themeDef = CERT_THEMES.find((t) => t.id === theme) ?? CERT_THEMES[0];
  const isSticker = fmt.transparent;

  const vm = useMemo(
    () =>
      buildCertViewModel({
        raceName,
        eventLabel: eventDef.label,
        eventKm: eventDef.km,
        dateKey,
        finishTime: time,
        runnerName,
        bibNumber,
        crewName,
        coursePoints,
        useCourse,
      }),
    [raceName, eventDef.label, eventDef.km, dateKey, time, runnerName, bibNumber, crewName, coursePoints, useCourse],
  );

  const timeSeconds = parseCertTime(time);
  const paceValue = formatCertPace(calcCertPaceSeconds(timeSeconds, eventDef.km));

  // Esc 닫기 + 배경 스크롤 잠금
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose, busy]);

  // 미리보기 캔버스 — 포맷·테마·입력값이 바뀔 때마다 다시 그린다
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderRaceCertificate(canvas, { format, theme, vm });
    if (!emblemReadyRef.current) {
      void preloadCertEmblem().then(() => {
        emblemReadyRef.current = true;
        setEmblemTick((v) => v + 1);
      });
    }
  }, [open, format, theme, vm, emblemTick]);

  const buildBlob = useCallback(async (): Promise<{ blob: Blob; fileName: string } | null> => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    // 엠블럼 이미지가 아직 안 왔으면 로드를 기다린 뒤 그려서 다운로드 PNG 에 엠블럼이 빠지지 않게 한다
    await preloadCertEmblem();
    emblemReadyRef.current = true;
    renderRaceCertificate(canvas, { format, theme, vm });
    const blob = await canvasToCertPngBlob(canvas);
    const fileName = certFileName({ raceName: vm.raceName, timeLabel: vm.timeLabel, format });
    return { blob, fileName };
  }, [format, theme, vm]);

  async function onDownload() {
    if (busy) return;
    if (!vm.ready) {
      setMessage("대회명과 완주 기록을 입력하면 기록증을 저장할 수 있어요. (예: 3:14:22)");
      return;
    }
    setBusy("download");
    setMessage(null);
    try {
      const out = await buildBlob();
      if (!out) throw new Error("no canvas");
      triggerDownload(out.blob, out.fileName);
      setMessage(
        isSticker
          ? `투명 PNG 를 저장했어요 (배경 α=0 · ${fmt.width}×${fmt.height} · ${out.fileName})`
          : `기록증 PNG 를 저장했어요 (${fmt.width}×${fmt.height} · ${out.fileName})`,
      );
    } catch {
      setMessage("이미지 저장에 실패했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(null);
    }
  }

  async function onShare() {
    if (busy) return;
    if (!vm.ready) {
      setMessage("대회명과 완주 기록을 입력하면 공유할 수 있어요. (예: 3:14:22)");
      return;
    }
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
            title: "CrewOne 완주 기록증",
            text: `${vm.raceName} ${vm.eventLabel} · ${vm.timeLabel} 완주 기록증`,
          });
          setMessage("공유 창을 열었어요. 인스타 스토리·카톡으로 바로 자랑해 보세요.");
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

  function fillSample() {
    setRaceName(CERT_SAMPLE.raceName);
    setEventId(CERT_SAMPLE.eventId);
    setTime(CERT_SAMPLE.time);
    setDateKey(CERT_SAMPLE.dateKey);
    setRunnerName(CERT_SAMPLE.runnerName);
    setBibNumber(CERT_SAMPLE.bibNumber);
    setCrewName(CERT_SAMPLE.crewName);
    setMessage(null);
  }

  if (!open) return null;
  if (typeof document === "undefined") return null;

  const rankingHref = certRankingHref({ eventId: eventDef.id, raceName, finishTime: time, dateKey });
  const fileName = certFileName({ raceName: vm.raceName, timeLabel: vm.timeLabel, format });

  return createPortal(
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/60 p-2.5 backdrop-blur-sm sm:p-4"
      onClick={onClose}
      role="presentation"
      data-testid="cert-modal"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="완주 기록증 카드 만들기"
        data-testid="cert-dialog"
        className="max-h-[96vh] w-full max-w-[940px] overflow-y-auto rounded-3xl bg-white p-3.5 shadow-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[16px] leading-tight font-extrabold tracking-tight text-slate-900">
              🏅 완주 기록증 카드
            </h2>
            <p className="mt-0.5 text-[11px] leading-snug font-semibold text-slate-500">
              대회 완주 기록으로 인스타 자랑용 기록증을 만들어요 · 로그인 없이도 바로 OK
            </p>
            {prefill?.contextLabel ? (
              <p className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-blue-700">
                <span className="truncate">🏁 {prefill.contextLabel}</span>
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              data-testid="cert-sample-fill"
              onClick={fillSample}
              className="rounded-lg border border-sky-200 bg-white px-2 py-1 text-[10.5px] font-extrabold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-50"
            >
              예시로 채우기
            </button>
            <button
              type="button"
              data-testid="cert-close"
              aria-label="닫기"
              className="rounded-xl px-2.5 py-1 text-[20px] leading-none text-slate-500 hover:bg-sky-50 hover:text-blue-700"
              onClick={onClose}
            >
              ×
            </button>
          </div>
        </div>

        {/* ① 포맷 3종 */}
        <div className="mt-3 grid grid-cols-3 gap-1.5" role="group" aria-label="기록증 포맷 선택">
          {CERT_FORMATS.map((f) => {
            const on = format === f.id;
            return (
              <button
                key={f.id}
                type="button"
                data-testid={`cert-format-${f.id}`}
                aria-pressed={on}
                data-active={on ? "true" : "false"}
                onClick={() => {
                  setFormat(f.id);
                  setMessage(null);
                }}
                className={`rounded-xl border px-1.5 py-1.5 text-center transition-colors ${
                  on
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-sky-100 bg-white text-slate-600 hover:border-sky-300"
                }`}
              >
                <span className="block text-[11px] leading-tight font-extrabold whitespace-nowrap">{f.name}</span>
                <span className="block text-[9.5px] leading-tight font-semibold text-slate-400">{f.sub}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-[264px_minmax(0,1fr)] md:items-start lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* ② 미리보기 + 테마 5종 */}
          <div className="mx-auto w-full max-w-[260px] md:sticky md:top-0 md:max-w-none">
            <div
              data-testid="cert-preview"
              data-preview-bg={isSticker ? (themeDef.stickerInk === "white" ? "dark" : "light") : "poster"}
              className="relative mx-auto w-full max-w-[228px] overflow-hidden rounded-2xl ring-1 ring-slate-200 md:max-w-[272px]"
              style={{
                aspectRatio: `${fmt.width} / ${fmt.height}`,
                ...(isSticker
                  ? checkerStyle(themeDef.stickerInk === "white")
                  : { backgroundColor: themeDef.bgBottom }),
              }}
            >
              <canvas
                ref={canvasRef}
                width={fmt.width}
                height={fmt.height}
                className="block h-full w-full"
                data-testid="cert-canvas"
                aria-label={`${fmt.name} 완주 기록증 미리보기`}
              />
            </div>
            <div
              data-testid="cert-file-info"
              className="mt-1.5 text-center text-[10.5px] leading-snug font-semibold text-slate-400"
            >
              {fmt.width}×{fmt.height} · {isSticker ? "배경 완전 투명 PNG (α=0)" : "PNG 포스터"}
            </div>

            <div className="mt-2 grid grid-cols-5 gap-1.5" role="group" aria-label="테마 포인트 선택">
              {CERT_THEMES.map((t) => {
                const on = theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`cert-theme-${t.id}`}
                    aria-pressed={on}
                    title={`${t.name} 테마`}
                    onClick={() => {
                      setTheme(t.id);
                      setMessage(null);
                    }}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-1.5 text-[10px] font-extrabold transition-colors ${
                      on
                        ? "border-blue-500 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-white text-slate-600 hover:border-blue-200"
                    }`}
                  >
                    <span
                      className="inline-block h-3.5 w-3.5 rounded-full ring-1 ring-black/10"
                      style={{ backgroundColor: t.swatch }}
                    />
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ③ 입력 + 액션 */}
          <div className="min-w-0 space-y-2.5">
            <label className="block text-[11.5px] font-bold text-slate-600">
              대회명
              <input
                value={raceName}
                onChange={(e) => {
                  setRaceName(e.target.value);
                  setMessage(null);
                }}
                maxLength={48}
                placeholder="예: SEOUL MARATHON 2027 (영문 권장)"
                data-testid="cert-input-race"
                className="field mt-1 !py-2 !text-[13px]"
              />
            </label>

            <div>
              <span className="block text-[11.5px] font-bold text-slate-600">종목</span>
              <div className="mt-1 flex flex-wrap gap-1.5" role="group" aria-label="종목 선택">
                {eventOptions.map((e) => {
                  const on = eventId === e.id;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      data-testid={`cert-event-${e.id}`}
                      aria-pressed={on}
                      onClick={() => setEventId(e.id)}
                      className={`rounded-xl border px-2.5 py-1.5 text-[11.5px] font-extrabold transition-colors ${
                        on
                          ? "border-blue-500 bg-blue-50 text-blue-700"
                          : "border-sky-100 bg-white text-slate-600 hover:border-sky-300"
                      }`}
                    >
                      {e.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block text-[11.5px] font-bold text-slate-600">
                완주 기록 *
                <input
                  value={time}
                  onChange={(e) => {
                    setTime(e.target.value);
                    setMessage(null);
                  }}
                  placeholder="예: 3:14:22"
                  inputMode="numeric"
                  data-testid="cert-input-time"
                  className="field mt-1 !py-2 font-mono !text-[13px]"
                />
              </label>
              <label className="block text-[11.5px] font-bold text-slate-600">
                대회 날짜 (선택)
                <input
                  type="date"
                  value={dateKey}
                  onChange={(e) => setDateKey(e.target.value)}
                  data-testid="cert-input-date"
                  className="field mt-1 !py-2 !text-[13px]"
                />
              </label>
            </div>

            {/* 평균 페이스 자동 계산 */}
            <div
              data-testid="cert-auto-pace"
              className="flex flex-wrap items-center justify-between gap-1 rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2 text-[11.5px] font-extrabold"
            >
              <span className="text-slate-500">
                평균 페이스{" "}
                <span data-testid="cert-auto-pace-value" className={paceValue ? "text-blue-600" : "text-slate-400"}>
                  {paceValue ? `${paceValue} /KM` : "기록 입력 시 자동 계산"}
                </span>
              </span>
              <span className="text-[10.5px] font-bold text-slate-400">
                {eventDef.label} · {eventDef.distanceLabel}
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block text-[11.5px] font-bold text-slate-600">
                러너 이름
                <input
                  value={runnerName}
                  onChange={(e) => setRunnerName(e.target.value)}
                  maxLength={28}
                  placeholder="예: GYOJIK LEE"
                  data-testid="cert-input-name"
                  className="field mt-1 !py-2 !text-[13px] uppercase"
                />
              </label>
              <label className="block text-[11.5px] font-bold text-slate-600">
                배번 (선택)
                <input
                  value={bibNumber}
                  onChange={(e) => setBibNumber(e.target.value)}
                  maxLength={12}
                  placeholder="예: 1225"
                  data-testid="cert-input-bib"
                  className="field mt-1 !py-2 !text-[13px]"
                />
              </label>
              <label className="block text-[11.5px] font-bold text-slate-600 sm:col-span-2">
                크루명 (선택)
                <input
                  value={crewName}
                  onChange={(e) => setCrewName(e.target.value)}
                  maxLength={28}
                  placeholder="예: BOOSTER RC"
                  data-testid="cert-input-crew"
                  className="field mt-1 !py-2 !text-[13px] uppercase"
                />
              </label>
            </div>

            {coursePoints.length >= 2 ? (
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-sky-100 bg-white px-3 py-2 text-[11.5px] font-extrabold text-slate-700">
                <input
                  type="checkbox"
                  checked={useCourse}
                  onChange={(e) => setUseCourse(e.target.checked)}
                  data-testid="cert-input-course"
                  className="h-4 w-4 accent-blue-600"
                />
                대회 코스 라인 넣기
                <span className="text-[10.5px] font-semibold text-slate-400">이 대회 GPX 코스를 미니멀 라인으로</span>
              </label>
            ) : null}

            {/* 액션 3종 */}
            <div className="grid gap-1.5 sm:grid-cols-3">
              <button
                type="button"
                data-testid="cert-download"
                disabled={busy != null}
                onClick={() => void onDownload()}
                className="rounded-xl bg-blue-600 px-2 py-2.5 text-[12.5px] font-extrabold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-50"
              >
                {busy === "download" ? "저장 중…" : "⬇ PNG 저장"}
              </button>
              <button
                type="button"
                data-testid="cert-share"
                disabled={busy != null}
                onClick={() => void onShare()}
                className="rounded-xl border border-sky-200 bg-white px-2 py-2.5 text-[12.5px] font-extrabold text-blue-700 shadow-sm transition-colors hover:bg-blue-50 disabled:opacity-50"
              >
                {busy === "share" ? "여는 중…" : "📤 공유하기"}
              </button>
              <Link
                href={rankingHref}
                data-testid="cert-ranking-link"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-xl border border-sky-200 bg-white px-2 py-2.5 text-center text-[12.5px] font-extrabold text-blue-700 shadow-sm transition-colors hover:bg-blue-50"
              >
                🏆 공식랭킹 인증하러 가기
              </Link>
            </div>

            <p
              data-testid="cert-message"
              aria-live="polite"
              className="min-h-[15px] text-center text-[11px] leading-snug font-bold text-blue-700 sm:text-left"
            >
              {message}
            </p>
            <p className="text-center text-[10.5px] font-semibold text-slate-400 sm:text-left">
              {isSticker ? "완전 투명 PNG (α=0)" : "미니멀 포스터 PNG"} · {fmt.width}×{fmt.height} · {fileName}
              {!vm.ready ? " · 대회명과 완주 기록을 입력하면 완성!" : ""}
            </p>
            <p className="text-[10px] leading-relaxed text-slate-400">
              평균 페이스는 완주 기록 ÷ 종목 거리로 자동 계산돼요. 이미지 안 문구는 영문 기준으로 디자인됐어요.
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * 「🏅 완주 기록증 만들기」 버튼 + 모달 — /live 상단 등에서 비로그인도 바로 체험.
 */
export function RaceCertificateLauncher({
  prefill,
  label = "🏅 완주 기록증 만들기",
  className,
  testId = "live-cert-launcher",
}: {
  prefill?: RaceCertificatePrefill;
  label?: string;
  className?: string;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-testid={testId}
        onClick={() => setOpen(true)}
        className={
          className ??
          "btn-ghost shrink-0 !px-3.5 !py-2 !text-[12.5px] whitespace-nowrap sm:!px-4 sm:!py-2.5 sm:!text-[13px]"
        }
      >
        {label}
      </button>
      {open ? (
        <RaceCertificateModal key={prefill?.raceName ?? "free"} open onClose={() => setOpen(false)} prefill={prefill} />
      ) : null}
    </>
  );
}
