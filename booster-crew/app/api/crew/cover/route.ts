import { randomBytes } from "crypto";

import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";

import { getSession, isPlatformAdmin, resolveManagedCrew } from "@/lib/auth";
import { CREW_MEDIA_BUCKET, deleteMediaUrls } from "@/lib/media-server";
import { MAX_IMAGE_BYTES_SERVER } from "@/lib/media-shared";
import { invalidateTtlCache } from "@/lib/server-cache";
import { getDb } from "@/lib/supabase";
import type { CrewRow } from "@/lib/types";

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

function revalidateCrewPages(crewId: string) {
  invalidateTtlCache("crew-directory");
  revalidatePath("/", "layout");
  revalidatePath("/home");
  revalidatePath("/lounge");
  revalidatePath("/crew");
  revalidatePath(`/crews/${crewId}`);
  revalidatePath(`/crews/${crewId}/room`);
}

async function requireCrewAdmin(request?: Request) {
  const session = await getSession();
  if (!session) {
    return { error: NextResponse.json({ ok: false, error: "로그인이 필요합니다." }, { status: 401 }) } as const;
  }
  // crewId 쿼리(홈의 2번째 크루 카드·운영자 콘솔 크루 정보 등)가 있으면 그 크루 기준으로 권한 판정 — 없으면 현재 활성 크루
  // 플랫폼 총관리자는 소속이 아닌 크루도 바로 수정할 수 있다.
  const url = request ? new URL(request.url) : null;
  const requestedCrewId = url?.searchParams.get("crewId")?.trim() || null;
  const managed = await resolveManagedCrew(session, requestedCrewId);
  if (!managed) {
    return { error: NextResponse.json({ ok: false, error: "소속 크루가 없습니다." }, { status: 403 }) } as const;
  }
  const { crew, member, membership } = managed;
  const platformAdmin = isPlatformAdmin(session.member);
  const approved = membership ? (membership.joinStatus ?? "approved") === "approved" : platformAdmin;
  if (!approved || !(member.crew_role === "owner" || member.crew_role === "manager" || platformAdmin)) {
    return {
      error: NextResponse.json(
        { ok: false, error: "크루장·운영진만 커버 사진을 바꿀 수 있습니다." },
        { status: 403 },
      ),
    } as const;
  }
  return { member, crew } as const;
}

/** 크루방 히어로 카드 커버(단체사진) 업로드·교체 — 크루장·운영진만 */
export async function POST(request: Request) {
  const auth = await requireCrewAdmin(request);
  if ("error" in auth) return auth.error;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "업로드 요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof Blob)) {
    return NextResponse.json({ ok: false, error: "커버 사진 파일을 선택해 주세요." }, { status: 400 });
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
  const path = `covers/${auth.crew.id}/${yyyy}${mm}/${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;

  const { error: uploadError } = await db.storage.from(CREW_MEDIA_BUCKET).upload(path, bytes, {
    contentType: mime,
    cacheControl: "31536000",
    upsert: false,
  });
  if (uploadError) {
    console.error("[crew/cover] upload", uploadError.message);
    return NextResponse.json({ ok: false, error: "커버 사진을 저장하지 못했습니다." }, { status: 500 });
  }
  const { data: publicData } = db.storage.from(CREW_MEDIA_BUCKET).getPublicUrl(path);
  const url = publicData.publicUrl;

  // 이전 커버(있으면)를 기억해 두었다가 교체 성공 후 Storage 객체 정리
  const { data: crewRow } = await db.from("crews").select("cover_image_url").eq("id", auth.crew.id).maybeSingle();
  const oldUrl = (crewRow as Pick<CrewRow, "cover_image_url"> | null)?.cover_image_url ?? null;

  const { error: updateError } = await db
    .from("crews")
    .update({ cover_image_url: url, updated_at: new Date().toISOString() })
    .eq("id", auth.crew.id);
  if (updateError) {
    console.error("[crew/cover] update", updateError.message);
    await db.storage.from(CREW_MEDIA_BUCKET).remove([path]).catch(() => undefined);
    return NextResponse.json({ ok: false, error: "커버 사진을 저장하지 못했습니다." }, { status: 500 });
  }
  if (oldUrl && oldUrl !== url) await deleteMediaUrls([oldUrl]);
  revalidateCrewPages(auth.crew.id);

  return NextResponse.json({ ok: true, url });
}

/** 크루방 커버 사진 삭제 — 크루장·운영진만 */
export async function DELETE(request: NextRequest) {
  const auth = await requireCrewAdmin(request);
  if ("error" in auth) return auth.error;

  const db = getDb();
  const { data: crewRow } = await db.from("crews").select("cover_image_url").eq("id", auth.crew.id).maybeSingle();
  const oldUrl = (crewRow as Pick<CrewRow, "cover_image_url"> | null)?.cover_image_url ?? null;

  const { error } = await db
    .from("crews")
    .update({ cover_image_url: null, updated_at: new Date().toISOString() })
    .eq("id", auth.crew.id);
  if (error) {
    console.error("[crew/cover] clear", error.message);
    return NextResponse.json({ ok: false, error: "커버 사진을 삭제하지 못했습니다." }, { status: 500 });
  }
  if (oldUrl) await deleteMediaUrls([oldUrl]);
  revalidateCrewPages(auth.crew.id);

  return NextResponse.json({ ok: true });
}
