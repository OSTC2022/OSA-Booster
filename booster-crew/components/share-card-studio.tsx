"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  canvasToPngBlob,
  loadShareImage,
  renderShareCard,
  type ShareBadgeStamp,
  type ShareDefaultBackground,
  type ShareDisplayOptions,
} from "@/components/share-card-canvas";
import type { MemberBadgeResult } from "@/lib/badges";
import { BADGE_TIERS } from "@/lib/badges";
import {
  SHARE_RATIOS,
  SHARE_TEMPLATES,
  formatShareClock,
  formatShareKm,
  formatSharePace,
  isTemplateAvailable,
  shareTemplateById,
  shareRatioSize,
  type ShareCardRatioId,
  type ShareRecord,
  type ShareTemplateId,
} from "@/lib/share-card";

const TOGGLE_DEFS: { key: keyof ShareDisplayOptions; label: string }[] = [
  { key: "distance", label: "거리" },
  { key: "duration", label: "시간" },
  { key: "pace", label: "평균 페이스" },
  { key: "heartRate", label: "심박" },
  { key: "date", label: "날짜" },
  { key: "crew", label: "크루명" },
  { key: "name", label: "내 이름" },
  { key: "badgeStamp", label: "뱃지 도장" },
  { key: "watermark", label: "워터마크" },
];

const DEFAULT_SHOW: ShareDisplayOptions = {
  distance: true,
  duration: true,
  pace: true,
  heartRate: true,
  date: true,
  crew: true,
  name: true,
  badgeStamp: true,
  watermark: true,
};

const BG_OPTIONS: { id: ShareDefaultBackground; label: string; swatch: string }[] = [
  { id: "navy", label: "딥 네이비", swatch: "linear-gradient(135deg,#040b1f,#0a2463,#1d4ed8,#0ea5e9)" },
  { id: "sunset", label: "선셋", swatch: "linear-gradient(135deg,#2e1065,#7c2d12,#ea580c,#fbbf24)" },
  { id: "track", label: "트랙", swatch: "linear-gradient(135deg,#071a44,#1e3a8a,#0b2a6b)" },
];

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
 * /me — 러닝 공유 카드 스튜디오 모달
 *  · 사진(로컬 ObjectURL) + 딤/위치 조절 + 비율(9:16 · 4:5 · 1:1) + 템플릿 8종 + 표시 항목 토글
 *  · Canvas 2D 로 1080px PNG 생성 → 이미지 저장 / Web Share API 공유(미지원 시 저장 폴백)
 *  · 월간 마일리지 해금 템플릿은 잠금 미리보기(저장 불가) + 진행률 게이지, 운영자는 미리보기 해금 토글 가능
 */
export function ShareCardStudio({
  open,
  records,
  initialRecordId,
  memberName,
  crewName,
  crewColor,
  monthKm,
  badges,
  isAdmin,
  onClose,
}: {
  open: boolean;
  records: ShareRecord[];
  initialRecordId: string | null;
  memberName: string;
  crewName: string;
  crewColor: string;
  monthKm: number;
  badges: MemberBadgeResult[];
  isAdmin: boolean;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoUrlRef = useRef<string | null>(null);

  const [recordId, setRecordId] = useState<string | null>(initialRecordId);
  const [template, setTemplate] = useState<ShareTemplateId>("clean");
  const [ratio, setRatio] = useState<ShareCardRatioId>("4:5");
  const [show, setShow] = useState<ShareDisplayOptions>(DEFAULT_SHOW);
  const [stampBadgeId, setStampBadgeId] = useState<string | null>(null);
  const [photoImg, setPhotoImg] = useState<HTMLImageElement | null>(null);
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoDim, setPhotoDim] = useState(0.35);
  const [photoPosX, setPhotoPosX] = useState(50);
  const [photoPosY, setPhotoPosY] = useState(50);
  const [defaultBackground, setDefaultBackground] = useState<ShareDefaultBackground>("navy");
  const [adminPreview, setAdminPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const record = useMemo(
    () => records.find((r) => r.id === recordId) ?? records[0] ?? null,
    [records, recordId],
  );
  const hasLaps = Boolean(record && record.laps.length > 0);
  const earnedBadges = useMemo(
    () => badges.filter((b) => b.earned).sort((a, b) => b.priority - a.priority),
    [badges],
  );
  const stampBadge = useMemo(
    () => earnedBadges.find((b) => b.id === stampBadgeId) ?? earnedBadges[0] ?? null,
    [earnedBadges, stampBadgeId],
  );

  // 모달 열림/기록 변경 시 초기화
  useEffect(() => {
    if (!open) return;
    setRecordId(initialRecordId ?? records[0]?.id ?? null);
    setTemplate("clean");
    setShow(DEFAULT_SHOW);
    setAdminPreview(false);
    setMessage(null);
  }, [open, initialRecordId, records]);

  // 랩타임 데이터가 없는 기록으로 바뀌면 랩 템플릿 해제
  useEffect(() => {
    if (template === "laps" && record && record.laps.length === 0) setTemplate("clean");
  }, [record, template]);

  // 사진 ObjectURL 정리
  useEffect(() => {
    return () => {
      if (photoUrlRef.current) {
        URL.revokeObjectURL(photoUrlRef.current);
        photoUrlRef.current = null;
      }
    };
  }, []);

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

  const tplDef = shareTemplateById(template);
  const avail = isTemplateAvailable({ template: tplDef, hasLaps, monthKm, adminPreview });
  const locked = tplDef.kind === "unlock" && !avail.unlocked;
  const lockedLabel =
    locked && tplDef.unlockKm
      ? `이번 달 ${tplDef.unlockKm}km 달성 시 해금 · 현재 ${monthKm.toFixed(1)} / ${tplDef.unlockKm}km`
      : null;

  const badgeStamp: ShareBadgeStamp | null =
    show.badgeStamp && stampBadge
      ? {
          emoji: stampBadge.emoji,
          name: stampBadge.name,
          tier: stampBadge.tier,
          mark: stampBadge.mark ?? null,
          markSub: stampBadge.markSub ?? null,
        }
      : null;

  // Canvas 렌더 (상태가 바뀔 때마다 1080px 캔버스를 다시 그린다)
  useEffect(() => {
    if (!open || !record) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderShareCard(canvas, {
      template,
      ratio,
      record,
      memberName,
      crewName,
      crewColor,
      show,
      badgeStamp,
      photo: photoImg,
      photoDim,
      photoPosX,
      photoPosY,
      defaultBackground,
      monthKm,
      locked,
      lockedLabel: lockedLabel ? lockedLabel.replace(" / ", "\u00A0/\u00A0") : null,
    });
  }, [
    open,
    template,
    ratio,
    record,
    memberName,
    crewName,
    crewColor,
    show,
    badgeStamp,
    photoImg,
    photoDim,
    photoPosX,
    photoPosY,
    defaultBackground,
    monthKm,
    locked,
    lockedLabel,
  ]);

  const onPickPhoto = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage("이미지 파일(jpg · png · webp 등)만 선택할 수 있습니다.");
      return;
    }
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    const url = URL.createObjectURL(file);
    photoUrlRef.current = url;
    setPhotoBusy(true);
    setMessage(null);
    void loadShareImage(url)
      .then((img) => {
        if (!img) {
          setMessage("사진을 불러오지 못했습니다. 다른 이미지로 시도해 주세요.");
          return;
        }
        setPhotoImg(img);
        setPhotoName(file.name);
        setPhotoDim(0.35);
        setPhotoPosX(50);
        setPhotoPosY(50);
      })
      .finally(() => setPhotoBusy(false));
    e.target.value = "";
  }, []);

  const onRemovePhoto = useCallback(() => {
    if (photoUrlRef.current) {
      URL.revokeObjectURL(photoUrlRef.current);
      photoUrlRef.current = null;
    }
    setPhotoImg(null);
    setPhotoName(null);
    setMessage(null);
  }, []);

  function selectTemplate(id: ShareTemplateId) {
    const def = shareTemplateById(id);
    if (def.kind === "laps" && !hasLaps) return;
    setTemplate(id);
    setMessage(null);
  }

  function toggleShow(key: keyof ShareDisplayOptions) {
    setShow((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function onSave() {
    if (!record || locked || saving) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    setMessage(null);
    try {
      const blob = await canvasToPngBlob(canvas);
      triggerDownload(blob, `crewhub-${template}-${record.dateKey}.png`);
      setMessage("PNG 이미지를 저장했습니다. (1080px 고화질)");
    } catch {
      setMessage("이미지 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  }

  async function onShare() {
    if (!record || locked || saving) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    setMessage(null);
    try {
      const blob = await canvasToPngBlob(canvas);
      const fileName = `crewhub-${template}-${record.dateKey}.png`;
      const file = new File([blob], fileName, { type: "image/png" });
      const canShareFiles =
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] });
      if (canShareFiles) {
        try {
          await navigator.share({
            files: [file],
            title: "CrewHub 러닝 카드",
            text: `${memberName} · ${formatShareKm(record.distanceKm)}km 러닝`,
          });
          setMessage("공유 창을 열었습니다.");
          setSaving(false);
          return;
        } catch (err) {
          if ((err as Error)?.name === "AbortError") {
            setSaving(false);
            return;
          }
          // 공유 실패 시 아래 저장 폴백
        }
      }
      triggerDownload(blob, fileName);
      setMessage("이 기기에서는 공유 API를 지원하지 않아 PNG 이미지로 저장했습니다.");
    } catch {
      setMessage("공유용 이미지를 만들지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  const ratioSize = shareRatioSize(ratio);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="러닝 공유 카드 스튜디오"
        data-testid="share-card-studio"
        className="panel max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-t-3xl p-4 shadow-2xl sm:rounded-3xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-extrabold tracking-tight text-slate-900 sm:text-[18px]">
              🎨 러닝 공유 카드 스튜디오
            </h2>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500">
              사진을 올리고 템플릿을 골라 스트라바 감성 카드로 자랑해 보세요. 사진은 브라우저에서만 처리되고 저장되지
              않습니다.
            </p>
          </div>
          <button
            type="button"
            data-testid="share-card-close"
            aria-label="닫기"
            className="shrink-0 rounded-xl px-2.5 py-1 text-[20px] leading-none text-slate-500 hover:bg-sky-50 hover:text-blue-700"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {!record ? (
          <p className="py-10 text-center text-[13px] text-slate-500">공유할 러닝 기록이 없습니다.</p>
        ) : (
          <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
            {/* 좌: 미리보기 + 저장/공유 */}
            <div className="flex flex-col items-center gap-3">
              <div className="relative flex w-full items-center justify-center rounded-2xl bg-gradient-to-b from-slate-100 to-sky-50 p-3 ring-1 ring-sky-100">
                <canvas
                  ref={canvasRef}
                  data-testid="share-card-canvas"
                  aria-label="공유 카드 미리보기"
                  className="h-auto max-h-[56vh] w-auto max-w-full rounded-2xl shadow-[0_18px_50px_-18px_rgba(15,23,42,0.55)]"
                />
                {locked && (
                  <span className="absolute top-4 left-4 rounded-full bg-slate-900/85 px-3 py-1 text-[10.5px] font-extrabold text-white">
                    🔒 잠금 템플릿 미리보기
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold text-slate-500">
                <span data-testid="share-current-template">{tplDef.name}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {ratioSize.w}×{ratioSize.h}px PNG
                </span>
                {record.laps.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-cyan-700">랩타임 {record.laps.length}개</span>
                  </>
                )}
              </div>

              {locked && lockedLabel && (
                <div
                  data-testid="share-lock-note"
                  className="w-full rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-center text-[11.5px] font-bold text-amber-800"
                >
                  🔒 {lockedLabel} — 달성하면 바로 저장·공유할 수 있어요.
                </div>
              )}

              {message && (
                <p
                  data-testid="share-card-message"
                  className="w-full rounded-xl bg-sky-50 px-3 py-2 text-center text-[11.5px] font-bold text-blue-700"
                >
                  {message}
                </p>
              )}

              <div className="flex w-full flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="share-card-save"
                  onClick={() => void onSave()}
                  disabled={saving || locked || !record}
                  className="btn-primary flex-1 !py-3 !text-[13px] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {saving ? "생성 중…" : locked ? "🔒 이미지 저장 (잠금)" : "📥 이미지 저장"}
                </button>
                <button
                  type="button"
                  data-testid="share-card-share"
                  onClick={() => void onShare()}
                  disabled={saving || locked || !record}
                  className="btn-ghost flex-1 !py-3 !text-[13px] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  📤 공유
                </button>
              </div>
              <p className="text-center text-[10.5px] leading-relaxed text-slate-400">
                이미지 저장은 1080px 고화질 PNG 로 다운로드되고, 모바일에서는 공유 버튼으로 인스타 스토리·메신저에 바로
                공유할 수 있어요.
              </p>
            </div>

            {/* 우: 조절 패널 */}
            <div className="space-y-4">
              {/* 기록 선택 */}
              <div>
                <label
                  className="mb-1.5 block text-[12px] font-extrabold text-slate-700"
                  htmlFor="share-record-select"
                >
                  기록 선택
                </label>
                <select
                  id="share-record-select"
                  data-testid="share-record-select"
                  className="field !py-2 !text-[12.5px]"
                  value={record.id}
                  onChange={(e) => {
                    setRecordId(e.target.value);
                    setMessage(null);
                  }}
                >
                  {records.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.dateLabel} · {r.activityLabel} · {formatShareKm(r.distanceKm)}km
                      {r.durationSeconds ? ` · ${formatShareClock(r.durationSeconds)}` : ""}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
                  평균 페이스 {formatSharePace(record.paceSecPerKm)}/km
                  {record.avgHr ? ` · 평균 심박 ${record.avgHr}bpm` : " · 심박 데이터 없음"} ·{" "}
                  {record.laps.length > 0 ? `랩타임 ${record.laps.length}개` : "랩타임 데이터 없음"}
                </p>
              </div>

              {/* 템플릿 */}
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <span className="text-[12px] font-extrabold text-slate-700">템플릿</span>
                  <span className="text-[10px] font-bold text-slate-400">
                    이번 달 {monthKm.toFixed(1)}km · 스페셜 해금 기준 100 / 200 / 300km
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2" data-testid="share-template-grid">
                  {SHARE_TEMPLATES.map((tpl) => {
                    const tplAvail = isTemplateAvailable({ template: tpl, hasLaps, monthKm, adminPreview });
                    const tileLocked = tpl.kind === "unlock" && !tplAvail.unlocked;
                    const disabled = tpl.kind === "laps" && !hasLaps;
                    const selected = template === tpl.id;
                    const target = tpl.unlockKm ?? 0;
                    const pct = target > 0 ? Math.min(100, Math.round((monthKm / target) * 100)) : 0;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        data-testid={`share-template-${tpl.id}`}
                        data-locked={tileLocked ? "true" : "false"}
                        data-disabled={disabled ? "true" : "false"}
                        aria-pressed={selected}
                        disabled={disabled}
                        onClick={() => selectTemplate(tpl.id)}
                        title={disabled ? (tplAvail.reason ?? tpl.name) : tpl.name}
                        className={`relative overflow-hidden rounded-xl border p-2 text-left transition-all ${
                          selected
                            ? "border-blue-500 bg-blue-50/70 ring-2 ring-blue-200"
                            : "border-sky-100 bg-white hover:border-blue-200"
                        } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="h-8 w-11 shrink-0 rounded-lg ring-1 ring-black/5"
                            style={{ background: tpl.swatch }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1 text-[11px] leading-tight font-extrabold text-slate-800">
                              <span className="truncate">{tpl.name}</span>
                              {tileLocked && <span aria-hidden="true">🔒</span>}
                            </div>
                            <div className="mt-0.5 line-clamp-1 text-[9.5px] font-semibold text-slate-500">
                              {tpl.sub}
                            </div>
                          </div>
                        </div>

                        {tpl.kind === "unlock" && (
                          <div className="mt-1.5">
                            {tileLocked ? (
                              <div data-testid={`share-unlock-progress-${tpl.id}`}>
                                <div className="flex items-center justify-between gap-1 text-[9px] leading-tight font-bold text-slate-500">
                                  <span className="truncate">🔒 {tpl.unlockKm}km 해금</span>
                                  <span className="shrink-0 tabular-nums">
                                    {monthKm.toFixed(1)} / {tpl.unlockKm}km
                                  </span>
                                </div>
                                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-sky-400 to-blue-500"
                                    style={{ width: `${monthKm > 0 ? Math.max(pct, 4) : 0}%` }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <div className="text-[9.5px] font-extrabold text-emerald-600">
                                {adminPreview && monthKm < target
                                  ? "🛠 운영자 미리보기 해금"
                                  : "✨ 해금 완료 — 사용 가능"}
                              </div>
                            )}
                          </div>
                        )}
                        {tpl.kind === "laps" && (
                          <div className="mt-1.5 text-[9px] leading-tight font-bold text-slate-500">
                            {hasLaps
                              ? `랩타임 ${record.laps.length}개 감지 — 사용 가능`
                              : "랩타임 데이터가 있는 기록에서 활성화됩니다"}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 비율 */}
              <div>
                <div className="mb-1.5 text-[12px] font-extrabold text-slate-700">비율</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {SHARE_RATIOS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      data-testid={`share-ratio-${r.id.replace(":", "x")}`}
                      aria-pressed={ratio === r.id}
                      onClick={() => setRatio(r.id)}
                      className={`rounded-xl border px-2 py-2 text-[11.5px] font-extrabold transition-colors ${
                        ratio === r.id
                          ? "border-blue-500 bg-blue-50 text-blue-700"
                          : "border-sky-100 bg-white text-slate-600 hover:border-blue-200"
                      }`}
                    >
                      {r.id} <span className="font-bold text-slate-400">{r.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 사진 */}
              <div>
                <div className="mb-1.5 text-[12px] font-extrabold text-slate-700">
                  사진 <span className="font-bold text-slate-400">— 서버 저장 없음</span>
                </div>
                <div className="rounded-xl border border-sky-100 bg-sky-50/40 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="share-photo-input"
                      className="btn-ghost cursor-pointer !px-3 !py-2 !text-[12px]"
                    >
                      📷 {photoBusy ? "불러오는 중…" : photoImg ? "사진 변경" : "사진 선택"}
                    </label>
                    <input
                      id="share-photo-input"
                      data-testid="share-photo-input"
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={onPickPhoto}
                    />
                    {photoImg && (
                      <button
                        type="button"
                        data-testid="share-photo-remove"
                        onClick={onRemovePhoto}
                        className="text-[11.5px] font-bold text-slate-500 hover:text-red-600"
                      >
                        제거
                      </button>
                    )}
                    {photoName && (
                      <span className="min-w-0 flex-1 truncate text-[11px] text-slate-500">{photoName}</span>
                    )}
                  </div>

                  {photoImg ? (
                    <div className="mt-3 space-y-2.5">
                      <label className="block text-[11px] font-bold text-slate-600">
                        어둡게 (딤){" "}
                        <span className="float-right tabular-nums">{Math.round(photoDim * 100)}%</span>
                        <input
                          data-testid="share-photo-dim"
                          type="range"
                          min={0}
                          max={80}
                          value={Math.round(photoDim * 100)}
                          onChange={(e) => setPhotoDim(Number(e.target.value) / 100)}
                          className="mt-1 w-full accent-blue-600"
                        />
                      </label>
                      <label className="block text-[11px] font-bold text-slate-600">
                        사진 세로 위치 <span className="float-right tabular-nums">{photoPosY}%</span>
                        <input
                          data-testid="share-photo-pos-y"
                          type="range"
                          min={0}
                          max={100}
                          value={photoPosY}
                          onChange={(e) => setPhotoPosY(Number(e.target.value))}
                          className="mt-1 w-full accent-blue-600"
                        />
                      </label>
                      <label className="block text-[11px] font-bold text-slate-600">
                        사진 가로 위치 <span className="float-right tabular-nums">{photoPosX}%</span>
                        <input
                          data-testid="share-photo-pos-x"
                          type="range"
                          min={0}
                          max={100}
                          value={photoPosX}
                          onChange={(e) => setPhotoPosX(Number(e.target.value))}
                          className="mt-1 w-full accent-blue-600"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="mt-2.5">
                      <div className="text-[11px] font-bold text-slate-600">
                        사진 없이 — 기본 배경 자동 사용
                      </div>
                      <div className="mt-1.5 flex gap-1.5">
                        {BG_OPTIONS.map((bg) => (
                          <button
                            key={bg.id}
                            type="button"
                            data-testid={`share-bg-${bg.id}`}
                            aria-pressed={defaultBackground === bg.id}
                            onClick={() => setDefaultBackground(bg.id)}
                            className={`flex flex-1 items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] font-extrabold transition-colors ${
                              defaultBackground === bg.id
                                ? "border-blue-500 bg-blue-50 text-blue-700"
                                : "border-sky-100 bg-white text-slate-600"
                            }`}
                          >
                            <span
                              className="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/10"
                              style={{ background: bg.swatch }}
                              aria-hidden="true"
                            />
                            {bg.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 표시 항목 */}
              <div>
                <div className="mb-1.5 text-[12px] font-extrabold text-slate-700">표시 항목</div>
                <div className="flex flex-wrap gap-1.5" data-testid="share-display-toggles">
                  {TOGGLE_DEFS.map((t) => {
                    const unavailable =
                      (t.key === "heartRate" && !record.avgHr) ||
                      (t.key === "badgeStamp" && earnedBadges.length === 0);
                    const on = show[t.key] && !unavailable;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        role="switch"
                        aria-checked={on}
                        disabled={unavailable}
                        data-testid={`share-toggle-${t.key}`}
                        onClick={() => toggleShow(t.key)}
                        title={
                          unavailable
                            ? t.key === "heartRate"
                              ? "이 기록에는 심박 데이터가 없습니다"
                              : "획득한 뱃지가 없습니다"
                            : undefined
                        }
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                          on
                            ? "border-blue-500 bg-blue-50 text-blue-700"
                            : "border-sky-100 bg-white text-slate-400"
                        } ${unavailable ? "cursor-not-allowed opacity-45" : "hover:border-blue-300"}`}
                      >
                        {on ? "✓ " : ""}
                        {t.label}
                      </button>
                    );
                  })}
                </div>
                {show.badgeStamp && stampBadge && (
                  <label className="mt-2 block text-[11px] font-bold text-slate-600">
                    도장 뱃지
                    <select
                      data-testid="share-stamp-select"
                      className="field mt-1 !py-1.5 !text-[12px]"
                      value={stampBadge.id}
                      onChange={(e) => setStampBadgeId(e.target.value)}
                    >
                      {earnedBadges.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.emoji} {b.name} · {BADGE_TIERS[b.tier].label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              {/* 운영자 미리보기 토글 */}
              {isAdmin && (
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-dashed border-violet-200 bg-violet-50/60 px-3 py-2.5 text-[11.5px] leading-relaxed font-bold text-violet-800">
                  <input
                    data-testid="share-admin-preview"
                    type="checkbox"
                    checked={adminPreview}
                    onChange={(e) => setAdminPreview(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-violet-600"
                  />
                  <span>
                    운영자 미리보기 — 잠긴 해금 템플릿을 해금 상태로 미리 보고 저장합니다. (일반 회원에게는 표시되지
                    않음)
                  </span>
                </label>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
