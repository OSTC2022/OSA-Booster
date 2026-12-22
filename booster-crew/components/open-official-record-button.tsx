"use client";

/** 공식기록 랭킹 상단 제목 옆 [+ 기록 등록] 버튼 — 하단 등록 창을 열고 스크롤한다 */
export function OpenOfficialRecordButton({ testId = "ranking-open-record-btn" }: { testId?: string }) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={() => {
        window.dispatchEvent(new CustomEvent("crewone:open-official-record"));
      }}
      className="btn-primary shrink-0 !px-3.5 !py-2 !text-[12.5px] sm:!px-4"
    >
      ＋ 기록 등록
    </button>
  );
}
