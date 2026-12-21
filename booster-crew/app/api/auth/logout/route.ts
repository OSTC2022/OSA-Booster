import { jsonOk } from "@/lib/api";
import { clearSessionCookie, endCurrentSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  // 현재 기기의 세션만 종료 (다른 기기의 로그인 유지)
  await endCurrentSession();
  const response = jsonOk();
  clearSessionCookie(response);
  return response;
}
