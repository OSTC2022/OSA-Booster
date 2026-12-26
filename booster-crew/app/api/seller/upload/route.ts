import { randomBytes } from "crypto";
import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { CREW_MEDIA_BUCKET } from "@/lib/media-server";
import { MAX_IMAGE_BYTES_SERVER } from "@/lib/media-shared";
import { getSellerRowByMember } from "@/lib/seller-server";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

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

/** 판매자 상품 이미지 업로드 — 기존 crew-media 버킷(공개 읽기) 재사용, shop/{sellerId}/ 경로에 저장 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: "로그인이 필요합니다." }, { status: 401 });
  const seller = await getSellerRowByMember(session.member.id);
  if (!seller || seller.status !== "active") {
    return NextResponse.json({ ok: false, error: "판매자만 상품 이미지를 올릴 수 있습니다." }, { status: 403 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "업로드 요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof Blob)) {
    return NextResponse.json({ ok: false, error: "사진 파일을 선택해 주세요." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES_SERVER) {
    return NextResponse.json({ ok: false, error: "사진 용량이 너무 큽니다. 다시 선택해 주세요." }, { status: 413 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = detectImageMime(bytes);
  if (!mime) {
    return NextResponse.json({ ok: false, error: "JPG · PNG · WebP 이미지만 업로드할 수 있습니다." }, { status: 400 });
  }

  const ext = EXT_BY_MIME[mime];
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const path = `shop/${seller.id}/${yyyy}${mm}/${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;

  const db = getDb();
  const { error } = await db.storage.from(CREW_MEDIA_BUCKET).upload(path, bytes, {
    contentType: mime,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) {
    console.error("[seller/upload]", error.message);
    return NextResponse.json({ ok: false, error: "사진을 저장하지 못했습니다." }, { status: 500 });
  }
  const { data: publicData } = db.storage.from(CREW_MEDIA_BUCKET).getPublicUrl(path);
  return NextResponse.json({ ok: true, url: publicData.publicUrl, size: bytes.length, contentType: mime });
}
