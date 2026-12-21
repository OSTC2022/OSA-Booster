import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isCrewAdmin } from "@/lib/auth";
import {
  CARD_BORDER_STYLES,
  CARD_FONT_STYLES,
  CREW_REGIONS,
  canUseCardStyles,
} from "@/lib/card-styles";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 크루 정보 수정 (크루장)
 *  · 이름·한 줄 소개·대표 색상·활동 지역·크루 소개글·정기런 안내
 *  · 구독 전용 카드 꾸미기(cardBorderStyle / cardFontStyle) — trialing/active 크루만 적용 가능
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member, crew } = auth.session;
  if (!isCrewAdmin(member)) return jsonError("크루장만 크루 정보를 바꿀 수 있습니다.", 403);

  const body = (await readJsonBody(request)) as Record<string, unknown>;
  const has = (key: string) => Object.prototype.hasOwnProperty.call(body, key);
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (has("name")) {
    const name = str(body.name);
    if (name.length < 2 || name.length > 30) return jsonError("크루 이름을 2~30자로 입력해 주세요.");
    update.name = name;
  }
  if (has("tagline")) {
    update.tagline = str(body.tagline).slice(0, 80) || null;
  }
  if (has("color")) {
    const raw = str(body.color);
    update.color = /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : crew.color;
  }
  if (has("region")) {
    const raw = str(body.region);
    if (!(CREW_REGIONS as readonly string[]).includes(raw)) {
      return jsonError("활동 지역을 선택해 주세요.");
    }
    update.region = raw;
  }
  if (has("description")) {
    update.description = str(body.description).slice(0, 500) || null;
  }
  if (has("regularRunInfo")) {
    update.regular_run_info = str(body.regularRunInfo).slice(0, 120) || null;
  }

  // 구독 전용 — 크루 소개 카드 꾸미기
  const wantsCardStyle = has("cardBorderStyle") || has("cardFontStyle");
  if (wantsCardStyle) {
    if (!canUseCardStyles(crew.subscription_status)) {
      return jsonError(
        "구독(무료 체험 포함) 중인 크루만 크루 소개 카드 꾸미기를 적용할 수 있습니다.",
        403,
      );
    }
    if (has("cardBorderStyle")) {
      const v = str(body.cardBorderStyle);
      if (!CARD_BORDER_STYLES.some((s) => s.id === v)) return jsonError("테두리 테마를 확인해 주세요.");
      update.card_border_style = v;
    }
    if (has("cardFontStyle")) {
      const v = str(body.cardFontStyle);
      if (!CARD_FONT_STYLES.some((s) => s.id === v)) return jsonError("글씨체 스타일을 확인해 주세요.");
      update.card_font_style = v;
    }
  }

  if (Object.keys(update).length <= 1) return jsonError("변경할 내용이 없습니다.");

  const db = getDb();
  const { error } = await db.from("crews").update(update).eq("id", crew.id);
  if (error) return jsonError(error.message, 500);
  return jsonOk();
}
