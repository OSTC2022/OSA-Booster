import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isPlatformAdmin } from "@/lib/auth";
import {
  getBetaInstantCrewApproval,
  setBetaInstantCrewApproval,
} from "@/lib/platform-settings";

export const dynamic = "force-dynamic";

/** 플랫폼 설정 조회 (플랫폼 관리자 전용) */
export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 볼 수 있습니다.", 403);
  }
  const betaInstantCrewApproval = await getBetaInstantCrewApproval();
  return jsonOk({ betaInstantCrewApproval });
}

/**
 * 플랫폼 설정 변경 (플랫폼 관리자 전용)
 *  · action = setBetaMode { enabled: boolean } — 베타 모드(새 크루 개설 즉시 승인) ON/OFF
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPlatformAdmin(auth.session.member)) {
    return jsonError("플랫폼 관리자만 설정을 바꿀 수 있습니다.", 403);
  }

  const body = await readJsonBody(request);
  const action = str(body.action);
  if (action !== "setBetaMode" && action !== "betaMode") {
    return jsonError("알 수 없는 요청입니다.");
  }
  if (typeof body.enabled !== "boolean") {
    return jsonError("ON/OFF 값을 확인해 주세요.");
  }
  const saved = await setBetaInstantCrewApproval(body.enabled);
  if (!saved.ok) {
    console.error("[admin/settings] setBetaMode", saved.error);
    return jsonError("설정을 저장하지 못했습니다.", 500);
  }
  revalidatePath("/admin");
  revalidatePath("/login");
  return jsonOk({ betaInstantCrewApproval: body.enabled });
}
