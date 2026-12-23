"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { compressCoverImage } from "@/components/image-uploader";

/**
 * 3D 플립 카드 뒷면 — 크루 커버 사진(단체사진) 업로드·교체 버튼 (크루장·운영진·총관리자 전용)
 *  · 사진 선택 즉시 기존 업로드 경로(`POST /api/crew/cover?crewId=…` — ⚙ 크루 설정의 커버 사진 업로드와 동일)로 저장
 *  · 저장 성공 → onUploaded(url) 로 앞면·뒷면 즉시 반영 + router.refresh() 로 /home · 크루방 · 광장 모두 갱신
 *  · variant "overlay" = 사진 위 우하단 컴팩트 [📷 사진 교체] / "empty" = 사진 없을 때 빈 뒷면 중앙 [📷 사진 넣기]
 */
export function CrewCoverFlipUpload({
  crewId,
  hasCover,
  testIdPrefix,
  onUploaded,
  variant = "overlay",
}: {
  crewId: string;
  hasCover: boolean;
  testIdPrefix: string;
  onUploaded?: (url: string) => void;
  variant?: "overlay" | "empty";
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("이미지 파일(jpg·png·webp)만 올릴 수 있어요.");
      return;
    }
    setBusy(true);
    try {
      const { blob } = await compressCoverImage(file);
      const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
      const form = new FormData();
      form.append("file", new File([blob], `cover.${ext}`, { type: blob.type }));
      const res = await fetch(`/api/crew/cover?crewId=${encodeURIComponent(crewId)}`, {
        method: "POST",
        body: form,
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "크루 사진을 저장하지 못했습니다.");
      }
      if (typeof data.url === "string" && data.url) onUploaded?.(data.url);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "크루 사진을 저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  const label = busy ? "저장 중…" : saved ? "저장됨 ✓" : hasCover ? "📷 사진 교체" : "📷 사진 넣기";
  const baseCls =
    variant === "overlay"
      ? "inline-flex h-9 items-center justify-center gap-1 rounded-full border border-white/40 bg-slate-900/60 px-3.5 text-[12px] font-extrabold text-white shadow-[0_10px_24px_-12px_rgba(15,23,42,0.85)] backdrop-blur-sm transition hover:bg-slate-900/80 active:scale-95 disabled:opacity-60"
      : "btn-primary mt-1 !h-10 !px-4 !py-0 !text-[12.5px] disabled:opacity-60";

  return (
    <div
      data-testid={`${testIdPrefix}-cover-upload-wrap`}
      data-no-flip
      className={
        variant === "overlay"
          ? "absolute right-3 bottom-3 z-20 flex max-w-[calc(100%-24px)] flex-col items-end gap-1"
          : "relative z-20 flex flex-col items-center gap-1"
      }
    >
      <button
        type="button"
        data-testid={`${testIdPrefix}-cover-upload-button`}
        data-has-cover={hasCover ? "true" : "false"}
        disabled={busy}
        onClick={(e) => {
          e.stopPropagation();
          inputRef.current?.click();
        }}
        className={baseCls}
      >
        {label}
      </button>
      {error ? (
        <p
          role="alert"
          data-testid={`${testIdPrefix}-cover-upload-error`}
          className="rounded-lg bg-rose-600/95 px-2 py-1 text-[10.5px] font-bold text-white"
        >
          {error}
        </p>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        data-testid={`${testIdPrefix}-cover-upload-file`}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void upload(file);
        }}
      />
    </div>
  );
}
