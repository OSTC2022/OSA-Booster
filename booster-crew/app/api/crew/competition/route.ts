import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { setCompetitionCrew } from "@/lib/crew-memberships";

export const dynamic = "force-dynamic";

/**
 * 대항전·챌린지 실적 집계 대표 크루 1개 설정 — 크루가 2개면 이 크루/저 크루 중 딱 1곳만 선택한다.
 *  · 이전 대표 크루는 자동으로 해제되어 이중 집계가 일어나지 않는다.
 *  · 가민 연결 행(crew_garmin_connections.crew_id)도 새 대표 크루를 따라간다.
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const crewId = str(body.crewId);
  if (!crewId) return jsonError("대항전 대표로 설정할 크루를 선택해 주세요.");
  const result = await setCompetitionCrew(auth.session.member.id, crewId);
  if (!result.ok) return jsonError(result.error, 403);
  return jsonOk({ crewId });
}
