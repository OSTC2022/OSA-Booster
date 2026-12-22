"use client";

import { useRef, useState } from "react";

import { IMAGE_QUALITY, MAX_IMAGE_EDGE, MAX_POST_IMAGES, formatBytesLabel } from "@/lib/media-shared";

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("이미지를 읽지 못했습니다."));
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

/** 브라우저 Canvas 자동 압축 — 최대 변 1200px, WebP/JPEG 품질 ~0.78 (과대 시 단계적 품질 조정) */
export async function compressPostImage(file: File): Promise<{ blob: Blob; size: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const wid = img.naturalWidth || img.width;
    const hei = img.naturalHeight || img.height;
    if (!wid || !hei) throw new Error("이미지 크기를 확인하지 못했습니다.");
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(wid, hei));
    const outW = Math.max(1, Math.round(wid * scale));
    const outH = Math.max(1, Math.round(hei * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("이미지를 처리하지 못했습니다.");
    // 투명 PNG → JPEG 변환 시 여백이 검게 보이지 않도록 흰색 배경
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, outW, outH);

    const targetBytes = 380 * 1024;
    let best: Blob | null = null;
    const qualities = [IMAGE_QUALITY, 0.68, 0.58, 0.48];
    for (const q of qualities) {
      const webp = await canvasToBlob(canvas, "image/webp", q);
      if (webp && webp.type === "image/webp" && webp.size > 0) {
        if (!best || webp.size < best.size) best = webp;
        if (webp.size <= targetBytes) break;
      } else {
        const jpeg = await canvasToBlob(canvas, "image/jpeg", q);
        if (jpeg && jpeg.size > 0) {
          if (!best || jpeg.size < best.size) best = jpeg;
          if (jpeg.size <= targetBytes) break;
        }
      }
    }
    if (!best) throw new Error("사진을 압축하지 못했습니다.");
    return { blob: best, size: best.size };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** 크루방 히어로 카드 커버(단체사진) — 최대 변 1600px, WebP/JPEG 품질 조정으로 경량 압축 */
export async function compressCoverImage(file: File): Promise<{ blob: Blob; size: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const wid = img.naturalWidth || img.width;
    const hei = img.naturalHeight || img.height;
    if (!wid || !hei) throw new Error("이미지 크기를 확인하지 못했습니다.");
    const COVER_MAX_EDGE = 1600;
    const scale = Math.min(1, COVER_MAX_EDGE / Math.max(wid, hei));
    const outW = Math.max(1, Math.round(wid * scale));
    const outH = Math.max(1, Math.round(hei * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("이미지를 처리하지 못했습니다.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, outW, outH);

    const targetBytes = 480 * 1024;
    let best: Blob | null = null;
    const qualities = [0.8, 0.7, 0.6, 0.5, 0.4];
    for (const q of qualities) {
      const webp = await canvasToBlob(canvas, "image/webp", q);
      if (webp && webp.type === "image/webp" && webp.size > 0) {
        if (!best || webp.size < best.size) best = webp;
        if (webp.size <= targetBytes) break;
      } else {
        const jpeg = await canvasToBlob(canvas, "image/jpeg", q);
        if (jpeg && jpeg.size > 0) {
          if (!best || jpeg.size < best.size) best = jpeg;
          if (jpeg.size <= targetBytes) break;
        }
      }
    }
    if (!best) throw new Error("사진을 압축하지 못했습니다.");
    return { blob: best, size: best.size };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * 원형 프로필 사진 · 크루 심볼용 — 가운데를 정사각형으로 잘라 size×size JPEG data URL 로 압축
 *  · /api/me/profile avatarUrl(≤400KB) · /api/crew/settings avatarUrl(≤600KB) 저장용
 */
export async function compressSquareImage(
  file: File,
  size = 256,
  quality = 0.86,
): Promise<{ dataUrl: string; size: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const wid = img.naturalWidth || img.width;
    const hei = img.naturalHeight || img.height;
    if (!wid || !hei) throw new Error("이미지 크기를 확인하지 못했습니다.");
    const side = Math.min(wid, hei);
    const sx = Math.round((wid - side) / 2);
    const sy = Math.round((hei - side) / 2);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("이미지를 처리하지 못했습니다.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
    let q = quality;
    let dataUrl = canvas.toDataURL("image/jpeg", q);
    // 400KB(약 400,000자) 이하로 맞추기 위해 품질을 단계적으로 낮춘다
    while (dataUrl.length > 380_000 && q > 0.4) {
      q = Math.round((q - 0.08) * 100) / 100;
      dataUrl = canvas.toDataURL("image/jpeg", q);
    }
    if (dataUrl.length > 400_000) throw new Error("사진 용량이 너무 커요. 더 작은 이미지를 올려 주세요.");
    return { dataUrl, size: file.size };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ImageUploader({
  value,
  onChange,
  max = MAX_POST_IMAGES,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  max?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastInfo, setLastInfo] = useState<string | null>(null);

  async function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setError(null);
    const remaining = Math.max(0, max - value.length);
    if (remaining <= 0) {
      setError(`사진은 최대 ${max}장까지 첨부할 수 있습니다.`);
      return;
    }
    const picked = files.slice(0, remaining);
    if (files.length > remaining) {
      setError(`사진은 최대 ${max}장까지 첨부할 수 있습니다. (${files.length - remaining}장 제외됨)`);
    }
    setUploading(true);
    setProgress({ done: 0, total: picked.length });
    const infos: string[] = [];
    let current = [...value];
    try {
      for (let i = 0; i < picked.length; i += 1) {
        const file = picked[i];
        if (!file.type.startsWith("image/")) {
          setError("이미지 파일(jpg·png·webp)만 첨부할 수 있습니다.");
          continue;
        }
        const { blob, size } = await compressPostImage(file);
        const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
        const form = new FormData();
        form.append("file", new File([blob], `photo-${i + 1}.${ext}`, { type: blob.type }));
        const res = await fetch("/api/media/upload", { method: "POST", body: form });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (!res.ok || data.ok !== true || typeof data.url !== "string") {
          throw new Error(typeof data.error === "string" ? data.error : "사진 업로드에 실패했습니다.");
        }
        current = [...current, data.url].slice(0, max);
        onChange(current);
        const finalSize = typeof data.size === "number" ? data.size : size;
        infos.push(`${formatBytesLabel(finalSize)} · ${blob.type === "image/webp" ? "WebP" : "JPEG"}`);
        setProgress({ done: i + 1, total: picked.length });
      }
      if (infos.length > 0) setLastInfo(`${picked.length}장 자동 압축 완료 (${infos.join(", ")})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "사진을 첨부하지 못했습니다.");
    } finally {
      setUploading(false);
      setProgress(null);
    }
  }

  function removeAt(index: number) {
    onChange(value.filter((_, i) => i !== index));
  }

  return (
    <div data-testid="image-uploader" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12px] font-bold text-slate-700">
          📷 사진 첨부 <span className="font-normal text-slate-400">({value.length}/{max})</span>
        </span>
        <span className="text-[11px] text-slate-400">최대 변 {MAX_IMAGE_EDGE}px · 자동 압축(JPEG/WebP)</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {value.map((url, index) => (
          <div
            key={`${url}-${index}`}
            data-testid={`image-preview-${index}`}
            className="relative h-24 w-24 overflow-hidden rounded-xl border border-sky-100 bg-sky-50"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`첨부 사진 ${index + 1}`} className="h-full w-full object-cover" />
            <button
              type="button"
              data-testid={`image-remove-${index}`}
              aria-label={`첨부 사진 ${index + 1} 삭제`}
              onClick={() => removeAt(index)}
              className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/70 text-[11px] font-bold text-white transition hover:bg-red-600"
            >
              ✕
            </button>
          </div>
        ))}

        {value.length < max ? (
          <label
            className={`flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-sky-200 bg-sky-50/60 text-center text-[11px] font-bold text-slate-500 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 ${
              uploading ? "pointer-events-none opacity-60" : ""
            }`}
          >
            <span className="text-[18px] leading-none">＋</span>
            <span>{uploading ? "업로드 중…" : "사진 추가"}</span>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              multiple
              className="hidden"
              data-testid="image-file-input"
              onChange={(e) => void handleFiles(e)}
            />
          </label>
        ) : null}
      </div>

      {uploading && progress ? (
        <p className="text-[11.5px] font-semibold text-blue-700">
          사진 압축·업로드 중… ({progress.done}/{progress.total})
        </p>
      ) : null}
      {lastInfo && !uploading ? <p className="text-[11px] text-slate-400">{lastInfo}</p> : null}
      {error ? <p className="text-[11.5px] font-semibold text-red-600">{error}</p> : null}
    </div>
  );
}
