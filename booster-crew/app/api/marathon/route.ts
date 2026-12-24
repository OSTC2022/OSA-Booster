import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import {
  toggleCrewPinnedMarathon,
  toggleSharedMarathonAlert,
  toggleSharedMarathonSignup,
  updateSharedMarathonSignupDistances,
} from "@/lib/shared-marathon-data";

export const dynamic = "force-dynamic";

/** 전역 공용 마라톤 대회 참여 신청·종목 변경·크루 상단 고정 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member } = auth.session;

  const body = await readJsonBody(request);
  const action = str(body.action);
  const eventId = str(body.eventId);

  switch (action) {
    case "toggle-signup": {
      if (!eventId) return jsonError("대회를 선택해 주세요.");
      const result = await toggleSharedMarathonSignup(member, eventId, body.distances);
      if (!result.ok) return jsonError(result.error);
      return jsonOk({
        signedUp: result.signedUp,
        signupCount: result.signupCount,
        distances: result.distances,
        signups: result.signups,
        memberId: result.memberId,
        memberName: result.memberName,
      });
    }
    case "toggle-alert": {
      if (!eventId) return jsonError("대회를 선택해 주세요.");
      const result = await toggleSharedMarathonAlert(member, eventId);
      if (!result.ok) return jsonError(result.error);
      return jsonOk({ subscribed: result.subscribed });
    }
    case "update-distances": {
      if (!eventId) return jsonError("대회를 선택해 주세요.");
      const result = await updateSharedMarathonSignupDistances(member, eventId, body.distances);
      if (!result.ok) return jsonError(result.error);
      return jsonOk({
        distances: result.distances,
        signupCount: result.signupCount,
        signups: result.signups,
      });
    }
    case "toggle-crew-pin": {
      const crewId = str(body.crewId);
      if (!crewId || !eventId) return jsonError("크루와 대회를 선택해 주세요.");
      const result = await toggleCrewPinnedMarathon(crewId, member, eventId);
      if (!result.ok) return jsonError(result.error);
      return jsonOk({ pinned: result.pinned });
    }
    default:
      return jsonError("알 수 없는 요청입니다.");
  }
}
