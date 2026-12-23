"use client";

import { useState } from "react";

import { CrewCoverFlipUpload } from "@/components/crew-cover-flip-upload";
import { FlipPhotoBack } from "@/components/flip-photo-back";

/**
 * MY CREW 카드 3D 플립 뒷면 — 크루 단체사진(커버) 표시 + 크루장·운영진·총관리자에게만 [📷 사진 넣기/교체] 버튼
 *  · 사진이 없으면 빈 뒷면 안내 + (관리자) 사진 넣기 버튼
 *  · 일반 회원에게는 사진만 깔끔하게 표시(업로드 버튼 숨김)
 *  · 업로드 성공 시 로컬 오버라이드로 뒷면에 즉시 반영 + router.refresh() 로 앞면·/home·크루방에 반영
 *  · testIdPrefix 로 기존 testid 유지: `${prefix}-back-cover`, `${prefix}-back-empty`
 */
export function CrewCardFlipBack({
  crewId,
  coverUrl,
  crewName,
  canManage = false,
  testIdPrefix,
  emptyTitle = "등록된 커버 사진이 없어요",
  emptyHint = "크루 단체사진을 올리면 카드 뒷면에 크게 보입니다.",
  onCoverChange,
}: {
  crewId: string;
  coverUrl: string | null | undefined;
  crewName: string;
  canManage?: boolean;
  testIdPrefix: string;
  emptyTitle?: string;
  emptyHint?: string;
  /** 업로드 성공 직후 부모 모달의 앞면 커버·hasCover 즉시 반영용 콜백 */
  onCoverChange?: (url: string) => void;
}) {
  const [override, setOverride] = useState<string | undefined>(undefined);
  const src = override !== undefined ? override : coverUrl ?? "";
  const hasCover = Boolean(src);

  function handleUploaded(url: string) {
    setOverride(url);
    onCoverChange?.(url);
  }

  if (hasCover) {
    return (
      <div className="relative h-full w-full" data-testid={`${testIdPrefix}-back-cover-wrap`}>
        <FlipPhotoBack src={src} alt={`${crewName} 크루 단체사진`} testId={`${testIdPrefix}-back-cover`} />
        {canManage ? (
          <CrewCoverFlipUpload
            crewId={crewId}
            hasCover
            testIdPrefix={`${testIdPrefix}-back`}
            onUploaded={handleUploaded}
            variant="overlay"
          />
        ) : null}
      </div>
    );
  }

  return (
    <div
      data-testid={`${testIdPrefix}-back-empty`}
      className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-sky-100 via-white to-blue-50 px-4 text-center"
    >
      <p className="text-[13px] font-extrabold text-slate-700">{emptyTitle}</p>
      <p className="text-[11px] leading-relaxed font-semibold text-slate-500">{emptyHint}</p>
      {canManage ? (
        <CrewCoverFlipUpload
          crewId={crewId}
          hasCover={false}
          testIdPrefix={`${testIdPrefix}-back`}
          onUploaded={handleUploaded}
          variant="empty"
        />
      ) : null}
    </div>
  );
}
