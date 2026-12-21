"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { CrewModal } from "@/components/crew-modal";

const OUTPUT_SIZE = 256;
const BASE_CENTER = OUTPUT_SIZE / 2;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const MAX_OFFSET = 168;

type LoadedImage = {
  img: HTMLImageElement;
  width: number;
  height: number;
};

function clampOffset(value: number): number {
  return Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, value));
}

function drawAvatar(
  target: HTMLCanvasElement | null,
  image: LoadedImage | null,
  zoom: number,
  offset: { x: number; y: number },
): void {
  if (!target) return;
  const ctx = target.getContext("2d");
  if (!ctx) return;
  target.width = OUTPUT_SIZE;
  target.height = OUTPUT_SIZE;
  // 빈 여백은 깔끔한 흰색 배경
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  if (!image) return;

  // 1.0x = 이미지 전체가 원형 안에 다 들어오는 크기(contain), 그 위에서 0.5x~2.5x 확대/축소
  const containScale = Math.min(OUTPUT_SIZE / image.width, OUTPUT_SIZE / image.height);
  const drawW = image.width * containScale * zoom;
  const drawH = image.height * containScale * zoom;
  const dx = BASE_CENTER - drawW / 2 + offset.x;
  const dy = BASE_CENTER - drawH / 2 + offset.y;

  ctx.save();
  ctx.beginPath();
  ctx.arc(BASE_CENTER, BASE_CENTER, BASE_CENTER, 0, Math.PI * 2);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image.img, dx, dy, drawW, drawH);
  ctx.restore();
}

/**
 * 크루 대표 사진 — 인스타그램형 원형 크롭/줌 편집 모달
 * · 0.5x ~ 2.5x 축소·확대 (축소 시 여백은 흰색)
 * · 마우스/터치 드래그로 원형 틀 안 위치 조절
 * · [적용 및 저장] 시 256×256 JPEG로 Canvas 렌더링하여 전달
 */
export function AvatarCropModal({
  file,
  open,
  pending = false,
  onClose,
  onApply,
  title = "🖼️ 크루 대표 사진 편집",
  description = "원형 틀 안에서 사진을 드래그해 위치를 맞추고, 슬라이더로 크기를 조절하세요. 아래 [적용 및 저장]을 누르면 256×256 JPEG로 저장됩니다.",
}: {
  file: File | null;
  open: boolean;
  pending?: boolean;
  title?: string;
  description?: string;
  onClose: () => void;
  onApply: (dataUrl: string) => void;
}) {
  const previewRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; baseX: number; baseY: number } | null>(null);
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  // 새 파일을 고를 때마다 중앙 정렬 · 1.0x(전체가 보이는 크기)로 초기화
  useEffect(() => {
    if (!open || !file) return;
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    let cancelled = false;
    img.onload = () => {
      if (cancelled) {
        URL.revokeObjectURL(objectUrl);
        return;
      }
      setImage({ img, width: img.naturalWidth, height: img.naturalHeight });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setLoadError(null);
    };
    img.onerror = () => {
      if (cancelled) return;
      URL.revokeObjectURL(objectUrl);
      setLoadError("이미지를 읽지 못했습니다. 다른 이미지 파일을 선택해 주세요.");
    };
    img.src = objectUrl;
    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [file, open]);

  // 미리보기 캔버스 다시 그리기
  useEffect(() => {
    drawAvatar(previewRef.current, image, zoom, offset);
  }, [image, zoom, offset, open]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!image) return;
      const canvas = previewRef.current;
      if (!canvas) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        baseX: offset.x,
        baseY: offset.y,
      };
    },
    [image, offset.x, offset.y],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const drag = dragRef.current;
      const canvas = previewRef.current;
      if (!drag || !canvas || drag.pointerId !== e.pointerId) return;
      const rect = canvas.getBoundingClientRect();
      const ratio = OUTPUT_SIZE / Math.max(1, rect.width);
      const nextX = clampOffset(drag.baseX + (e.clientX - drag.startX) * ratio);
      const nextY = clampOffset(drag.baseY + (e.clientY - drag.startY) * ratio);
      setOffset({ x: nextX, y: nextY });
    },
    [],
  );

  const onPointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      dragRef.current = null;
      try {
        previewRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  }, []);

  function reset() {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }

  function apply() {
    if (!image) return;
    const exportCanvas = document.createElement("canvas");
    drawAvatar(exportCanvas, image, zoom, offset);
    const dataUrl = exportCanvas.toDataURL("image/jpeg", 0.86);
    onApply(dataUrl);
  }

  return (
    <CrewModal
      open={open && file != null}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
      title={title}
      description={description}
      maxWidthClass="max-w-md"
      footer={
        <>
          <button
            type="button"
            className="btn-ghost !px-3.5 !py-2 !text-[12px]"
            disabled={pending}
            onClick={onClose}
            data-testid="avatar-edit-cancel"
          >
            취소
          </button>
          <button
            type="button"
            className="btn-primary !px-4 !py-2 !text-[12.5px]"
            disabled={pending || !image}
            onClick={apply}
            data-testid="avatar-edit-apply"
          >
            {pending ? "저장 중…" : "적용 및 저장"}
          </button>
        </>
      }
    >
      <div className="space-y-4" data-testid="avatar-crop-modal">
        <div
          className="mx-auto flex items-center justify-center rounded-full border border-sky-200 bg-white p-1.5 shadow-[0_14px_34px_-18px_rgba(37,99,235,0.55)]"
          style={{ width: 220, height: 220 }}
        >
          <canvas
            ref={previewRef}
            width={OUTPUT_SIZE}
            height={OUTPUT_SIZE}
            data-testid="avatar-crop-canvas"
            aria-label="원형 대표 사진 미리보기 (드래그로 위치 조절)"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="h-full w-full touch-none cursor-grab select-none rounded-full bg-white active:cursor-grabbing"
          />
        </div>

        {loadError ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-600">
            {loadError}
          </p>
        ) : null}

        <div className="rounded-xl border border-sky-100 bg-sky-50/60 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2 text-[12px] font-bold text-slate-700">
            <span>🔍 크기 조절 (축소 · 확대)</span>
            <span className="tabular-nums text-blue-700" data-testid="avatar-zoom-value">
              {Math.round(zoom * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            data-testid="avatar-zoom-slider"
            aria-label="사진 크기 조절"
            onChange={(e) => setZoom(Number(e.target.value))}
            className="mt-2 w-full accent-blue-600"
          />
          <div className="mt-1 flex items-center justify-between text-[10.5px] font-bold text-slate-400">
            <span>축소 50%</span>
            <span>전체 보기 100%</span>
            <span>확대 250%</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500">💡 미리보기를 드래그해 원 안 위치를 맞춰 보세요.</p>
            <button
              type="button"
              onClick={reset}
              data-testid="avatar-edit-reset"
              className="btn-ghost shrink-0 !px-2.5 !py-1 !text-[11px]"
            >
              ↺ 초기화
            </button>
          </div>
        </div>
      </div>
    </CrewModal>
  );
}
