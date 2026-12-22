/**
 * 3D 플립 카드 뒷면용 사진 — 원본 비율·구도를 절대 자르지 않는다.
 *  · 바탕 레이어: 같은 사진을 확대·블러로 꽉 채워 빈 여백(검정/흰 띠) 없이 감성적으로 채움
 *  · 전경 레이어: 원본 비율 그대로 object-contain — 좌우/상하 잘림 0%, 찌그러짐 0%
 *  · MY CREW · MY CARD · 크루방 히어로 카드 · 회원 프로필 카드 공용
 */
export function FlipPhotoBack({
  src,
  alt,
  testId,
  className = "",
}: {
  src: string;
  alt: string;
  testId?: string;
  className?: string;
}) {
  return (
    <div
      data-testid={testId}
      className={`absolute inset-0 overflow-hidden bg-slate-900 ${className}`}
    >
      {/* 바탕 레이어 — 흐릿하게 확대한 같은 사진으로 빈 여백 없이 채움 */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        aria-hidden="true"
        data-testid={testId ? `${testId}-bg` : undefined}
        className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover object-center opacity-70 blur-2xl"
      />
      <div className="pointer-events-none absolute inset-0 bg-slate-900/20" aria-hidden="true" />

      {/* 전경 레이어 — 원본 비율 그대로 object-contain (잘림·찌그러짐 없음) */}
      <div className="absolute inset-0 flex items-center justify-center p-2.5 sm:p-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          data-testid={testId ? `${testId}-img` : undefined}
          className="max-h-full max-w-full rounded-xl object-contain shadow-[0_14px_34px_-14px_rgba(15,23,42,0.6)]"
        />
      </div>
    </div>
  );
}
