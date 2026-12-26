import { jsonError, jsonOk, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import { getCrewDirectory } from "@/lib/crew-directory";

export const dynamic = "force-dynamic";

/**
 * 운영자 콘솔 회원 상세 → [크루 카드] 모달용 — 광장(CrewIntroModal)과 같은 크루 카드 데이터 1건
 *  · 플랫폼 관리자 전용 · 공개 정보(광장 크루 탐색과 동일)만 반환한다
 *  · 개설 승인 전(광장 목록에 없는) 크루는 404 로 안내
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 볼 수 있습니다.", 403);
  }
  const { id } = await params;
  const crewId = str(id);
  if (!crewId) return jsonError("크루를 선택해 주세요.", 400);
  try {
    const directory = await getCrewDirectory();
    const entry = directory.entries.find((e) => e.id === crewId) ?? null;
    if (!entry) {
      return jsonError("크루 카드를 찾을 수 없습니다. 아직 개설 승인 전인 크루일 수 있습니다.", 404);
    }
    return jsonOk({
      entry,
      seasonName: directory.seasonName,
      seasonCrewCount: directory.seasonCrewCount,
      windowDays: directory.windowDays,
    });
  } catch (error) {
    console.error("[admin/quick-access/crews/:id/card] GET", error instanceof Error ? error.message : error);
    return jsonError("크루 카드를 불러오지 못했습니다.", 500);
  }
}
