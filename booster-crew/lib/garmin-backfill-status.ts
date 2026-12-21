/**
 * 가민 과거 기록 백필(backfill) 요청 상태 → 화면 문구.
 *  · oneStep(onesteptc.com) /api/garmin/backfill 응답과 garmin_backfill_log.status 값을 공용으로 해석한다.
 */
export type GarminBackfillTone = "ok" | "warn" | "err";

export type GarminBackfillStatusInfo = {
  title: string;
  description: string;
  tone: GarminBackfillTone;
};

export function garminBackfillStatusInfo(status: string | null | undefined): GarminBackfillStatusInfo | null {
  if (!status) return null;
  switch (status) {
    case "accepted":
      return {
        title: "과거 가민 기록 요청 완료",
        description:
          "가민 서버에 최근 90일 기록을 요청했습니다. 가민이 백그라운드로 전송하며 보통 수 분~수 시간 안에 도착하고, 도착한 기록은 VDOT·훈련 러닝 기록에 자동 반영됩니다.",
        tone: "ok",
      };
    case "duplicate":
      return {
        title: "이미 요청한 기간",
        description: "같은 기간의 과거 기록을 이미 요청했습니다. 가민이 전송 중이거나 전송을 마친 기간입니다.",
        tone: "ok",
      };
    case "permission_denied":
      return {
        title: "과거 기록 불러오기 제한",
        description:
          "가민 계정 권한에 '과거 기록(Historical Data) 내보내기'가 없어 과거 기록을 받을 수 없습니다. 현재 가민 앱이 Starter Access(과거 데이터 미지원)라 백필이 거절됩니다. Enterprise Access 전환 후 가민을 다시 연동하면 동작합니다.",
        tone: "warn",
      };
    case "unauthorized":
      return {
        title: "가민 인증 만료",
        description: "가민 인증이 만료되었습니다. 가민 자동 연동을 해제한 뒤 다시 연결해 주세요.",
        tone: "err",
      };
    case "rate_limited":
      return {
        title: "가민 요청 한도 초과",
        description: "가민 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.",
        tone: "warn",
      };
    default:
      return {
        title: "과거 기록 불러오기 실패",
        description: "가민 서버 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.",
        tone: "err",
      };
  }
}

export const GARMIN_BACKFILL_TONE_CLASS: Record<GarminBackfillTone, string> = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warn: "border-amber-200 bg-amber-50 text-amber-800",
  err: "border-red-200 bg-red-50 text-red-700",
};
