/**
 * 게시판 사진·유튜브 공용 헬퍼 (클라이언트·서버 공용 순수 모듈)
 */

export const MAX_POST_IMAGES = 4;
export const MAX_IMAGE_EDGE = 1200;
export const IMAGE_QUALITY = 0.78;
export const MAX_IMAGE_BYTES_SERVER = 2 * 1024 * 1024;

/** 문자열/배열/JSON 문자열을 URL 목록으로 정규화 (http/https만, 중복 제거, 길이 제한) */
export function parseImageUrls(value: unknown): string[] {
  let raw: unknown = value;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      raw = JSON.parse(trimmed);
    } catch {
      raw = [trimmed];
    }
  }
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const url = item.trim();
    if (!url || url.length > 1000) continue;
    if (!/^https?:\/\//i.test(url)) continue;
    if (out.includes(url)) continue;
    out.push(url);
  }
  return out;
}

/** 본문에서 유튜브 영상 ID 추출 (watch, youtu.be, shorts, embed, live) */
export function extractYouTubeIds(text: string | null | undefined): string[] {
  const source = text ?? "";
  if (!source) return [];
  const ids: string[] = [];
  const patterns = [
    /(?:https?:\/\/)?(?:www\.|m\.|music\.)?youtube\.com\/watch\?(?:[^\s#]*&)?v=([A-Za-z0-9_-]{11})/g,
    /(?:https?:\/\/)?youtu\.be\/([A-Za-z0-9_-]{11})/g,
    /(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/shorts\/([A-Za-z0-9_-]{11})/g,
    /(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/embed\/([A-Za-z0-9_-]{11})/g,
    /(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/live\/([A-Za-z0-9_-]{11})/g,
  ];
  for (const re of patterns) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(source))) {
      const id = match[1];
      if (id && !ids.includes(id)) ids.push(id);
    }
  }
  return ids.slice(0, 6);
}

export function formatBytesLabel(bytes: number | null | undefined): string {
  const n = Number(bytes ?? 0);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)}MB`;
  return `${Math.max(1, Math.round(n / 1024))}KB`;
}
