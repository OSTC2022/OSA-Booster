/**
 * 사진 [교체]/[업로드] · [🗑️ 삭제] 버튼 공통 클래스.
 * ⚙ 내 카드 설정(원형 프로필 사진 · 커버 배경 사진)과 ⚙ 크루 설정(원형 크루 심볼 · 커버 사진)에서
 * 높이(h-8=32px) · 가로폭(min-w 64px) · 여백(px-2.5) · 글자(11.5px bold) · 라운드(12px)를
 * 0px 오차로 동일하게 유지한다. 수정 시 이 파일 한 곳만 바꾸면 4곳에 모두 반영된다.
 */
const PHOTO_ACTION_BTN_BASE =
  "!inline-flex !h-8 !min-w-[64px] shrink-0 items-center justify-center !rounded-xl !px-2.5 !py-0 !text-[11.5px] !leading-none !font-bold whitespace-nowrap transition disabled:opacity-50";

/** [교체]/[업로드] — btn-ghost 톤 (파란 테두리 · 흰 배경 · slate 글자) */
export const PHOTO_UPLOAD_BTN_CLASS = `btn-ghost ${PHOTO_ACTION_BTN_BASE}`;

/** [🗑️ 삭제] — 붉은 테두리 · 흰 배경 · rose 글자 (크기·여백·글자·라운드는 업로드 버튼과 완전 동일) */
export const PHOTO_DELETE_BTN_CLASS = `${PHOTO_ACTION_BTN_BASE} border border-rose-200 bg-white !text-rose-600 hover:bg-rose-50`;
