import { extractYouTubeIds } from "@/lib/media-shared";

/** 게시글 본문 — 줄바꿈 유지 + 본문 내 유튜브 URL 자동 임베드 미리보기 */
export function ContentBody({
  content,
  className = "",
}: {
  content: string;
  className?: string;
}) {
  const youtubeIds = extractYouTubeIds(content);
  return (
    <div className={className}>
      <div className="whitespace-pre-wrap text-[14px] leading-relaxed text-slate-800">
        {content || "(내용 없음)"}
      </div>
      {youtubeIds.length > 0 ? (
        <div className="mt-4 space-y-3" data-testid="youtube-embeds">
          {youtubeIds.map((id, index) => (
            <div
              key={id}
              data-testid={`youtube-embed-${index}`}
              className="overflow-hidden rounded-2xl border border-sky-100 bg-slate-950 shadow-[0_14px_34px_-20px_rgba(15,23,42,0.55)]"
            >
              <div className="relative aspect-video w-full">
                <iframe
                  src={`https://www.youtube.com/embed/${id}`}
                  title={`YouTube 미리보기 ${index + 1}`}
                  loading="lazy"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="absolute inset-0 h-full w-full"
                />
              </div>
            </div>
          ))}
          <p className="text-[11px] text-slate-400">
            본문의 유튜브 주소가 자동으로 미리보기로 표시됩니다.
          </p>
        </div>
      ) : null}
    </div>
  );
}
