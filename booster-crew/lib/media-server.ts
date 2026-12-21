import { getDb } from "@/lib/supabase";

export const CREW_MEDIA_BUCKET = "crew-media";
const PUBLIC_MARKER = `/storage/v1/object/public/${CREW_MEDIA_BUCKET}/`;

/** 공개 URL에서 crew-media 버킷 객체 경로를 추출 */
export function mediaStoragePathFromUrl(url: string): string | null {
  const trimmed = url.trim();
  const idx = trimmed.indexOf(PUBLIC_MARKER);
  if (idx < 0) return null;
  const rawPath = trimmed.slice(idx + PUBLIC_MARKER.length).split("?")[0];
  if (!rawPath) return null;
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
}

/** 게시글 삭제·사진 제거 시 Storage 객체도 함께 정리 (실패해도 본 작업은 계속) */
export async function deleteMediaUrls(urls: unknown): Promise<void> {
  const list = Array.isArray(urls) ? urls.filter((u): u is string => typeof u === "string") : [];
  const paths = list
    .map((url) => mediaStoragePathFromUrl(url))
    .filter((p): p is string => Boolean(p));
  if (paths.length === 0) return;
  try {
    const db = getDb();
    await db.storage.from(CREW_MEDIA_BUCKET).remove(paths);
  } catch (error) {
    console.error("[media] deleteMediaUrls", error instanceof Error ? error.message : error);
  }
}
