/**
 * 크루원(CrewOne) — 앱(배포) 버전 값
 *  · next.config.ts 의 `env.NEXT_PUBLIC_APP_VERSION` 으로 빌드 시점에 주입된다
 *      - Vercel Git 연결 배포: VERCEL_GIT_COMMIT_SHA (커밋 SHA)
 *      - Vercel 다른 배포: VERCEL_DEPLOYMENT_ID
 *      - 로컬 개발/빌드: dev-<시각>
 *  · 같은 값이 클라이언트 번들(지금 메모리에서 돌고 있는 JS)과 GET /api/version(서버) 양쪽에 박히므로,
 *    홈 화면 앱(PWA)이 백그라운드에서 돌아왔을 때 두 값이 다르면 "새 배포가 나왔다"는 뜻이다.
 */
export const APP_VERSION = (
  process.env.NEXT_PUBLIC_APP_VERSION ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.VERCEL_DEPLOYMENT_ID ||
  "dev"
).trim();
