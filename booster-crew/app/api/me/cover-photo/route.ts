import { randomBytes } from "crypto";

import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { requireSession } from "@/lib/api";
import { CREW_MEDIA_BUCKET, deleteMediaUrls } from "@/lib/media-server";
import { MAX_IMAGE_BYTES_SERVER } from "@/lib/media-shared";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * MY CARD 배경·뒷면 '카드 배경 사진' 업로드/삭제 (본인만)
 *  · 크루방 커버(/api/crew/cover)와 같은 패턴·검증: 용량 제한 · 매직바이트 MIME 확인(JPG/PNG/WebP) · crew-media Storage 저장
 *  · 브라우저에서 1600px WebP/JPEG 로 자동 압축한 파일을 받는다 (압축은 클라이언트 책임)
 *  · 교체·삭제 성공 후 이전 Storage 객체 정리 + 홈·계정 캐시 무효화
 */
function detectImageMime(bytes: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function revalidateMemberCardPages() {
  revalidatePath("/", "layout");
  revalidatePath("/home");
  revalidatePath("/account");
  revalidatePath("/lounge");
  revalidatePath("/board");
  revalidatePath("/ranking");
}

export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "업로드 요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof Blob)) {
    return NextResponse.json({ ok: false, error: "카드 배경 사진 파일을 선택해 주세요." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES_SERVER) {
    return NextResponse.json({ ok: false, error: "사진 용량이 너무 큽니다. 다시 선택해 주세요." }, { status: 413 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = detectImageMime(bytes);
  if (!mime) {
    return NextResponse.json(
      { ok: false, error: "JPG · PNG · WebP 이미지만 업로드할 수 있습니다." },
      { status: 400 },
    );
  }

  const db = getDb();
  const ext = EXT_BY_MIME[mime];
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const path = `member-covers/${member.id}/${yyyy}${mm}/${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;

  const { error: uploadError } = await db.storage.from(CREW_MEDIA_BUCKET).upload(path, bytes, {
    contentType: mime,
    cacheControl: "31536000",
    upsert: false,
  });
  if (uploadError) {
    console.error("[me/cover-photo] upload", uploadError.message);
    return NextResponse.json({ ok: false, error: "카드 배경 사진을 저장하지 못했습니다." }, { status: 500 });
  }
  const { data: publicData } = db.storage.from(CREW_MEDIA_BUCKET).getPublicUrl(path);
  const url = publicData.publicUrl;

  // 이전 배경 사진(있으면)을 기억해 두었다가 교체 성공 후 Storage 객체 정리
  const { data: memberRow } = await db
    .from("crew_members")
    .select("cover_photo_url")
    .eq("id", member.id)
    .maybeSingle();
  const oldUrl = (memberRow as Pick<CrewMemberRow, "cover_photo_url"> | null)?.cover_photo_url ?? null;

  const { error: updateError } = await db
    .from("crew_members")
    .update({ cover_photo_url: url, updated_at: new Date().toISOString() })
    .eq("id", member.id);
  if (updateError) {
    console.error("[me/cover-photo] update", updateError.message);
    await db.storage.from(CREW_MEDIA_BUCKET).remove([path]).catch(() => undefined);
    return NextResponse.json({ ok: false, error: "카드 배경 사진을 저장하지 못했습니다." }, { status: 500 });
  }
  if (oldUrl && oldUrl !== url) await deleteMediaUrls([oldUrl]);
  revalidateMemberCardPages();

  return NextResponse.json({ ok: true, url });
}

/** MY CARD 카드 배경 사진 삭제 (본인만) */
export async function DELETE() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  const db = getDb();
  const { data: memberRow } = await db
    .from("crew_members")
    .select("cover_photo_url")
    .eq("id", member.id)
    .maybeSingle();
  const oldUrl = (memberRow as Pick<CrewMemberRow, "cover_photo_url"> | null)?.cover_photo_url ?? null;

  const { error } = await db
    .from("crew_members")
    .update({ cover_photo_url: null, updated_at: new Date().toISOString() })
    .eq("id", member.id);
  if (error) {
    console.error("[me/cover-photo] clear", error.message);
    return NextResponse.json({ ok: false, error: "카드 배경 사진을 삭제하지 못했습니다." }, { status: 500 });
  }
  if (oldUrl) await deleteMediaUrls([oldUrl]);
  revalidateMemberCardPages();

  return NextResponse.json({ ok: true });
}
