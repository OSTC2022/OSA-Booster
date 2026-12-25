# osa-crewone → 크루원 (CrewOne)

러닝 크루들이 모여 겨루는 **크루원(CrewOne)** — 크루대항전·크루 월 구독·가민 자동 인증 플랫폼입니다.
GitHub 저장소: `https://github.com/OSTC2022/osa-crewone` (예전 이름 `OSA-Booster` — 기존 주소는 자동 리다이렉트).
Vercel 프로젝트 `osa-booster` (`https://crewhub-kr.vercel.app`, 기존 `https://osa-booster.vercel.app` 도 계속 열림)로 배포됩니다.

## 폴더 구조

| 경로 | 설명 |
| --- | --- |
| `booster-crew/` | **현재 운영 중인 크루원 앱** (Next.js 16 App Router + Tailwind 4 + Supabase). Vercel Root Directory = `booster-crew` |
| `OneStep-Coach-main/` | 2026-08 이전 부스터 러닝크루 시절의 원스텝 앱 스냅샷(보관용, 배포에 쓰지 않음) |

## 크루원 앱 한눈에

- **1호 크루** `부스터 러닝크루`가 기본 시드로 들어 있고, 다른 크루는 초대 코드/새 크루 만들기로 합류합니다.
- **크루대항전 보드 `/`**: 크루 간 총 누적 거리 랭킹 + 1인당 평균 거리 랭킹, 개인 TOP 5, 최근 러닝 피드(⌚ 가민 자동 인증 / ✍️ 직접 입력 배지).
- **크루 페이지 `/crews/[id]`**: 크루 내부 A팀 vs B팀 팀전, 크루원 랭킹, 최근 피드.
- **크루방 `/crews/[id]/room`** *(해당 크루 크루원 전용 — 글·댓글·참석뿐 아니라 보기도 크루원만)*: 크루별 카페형 커뮤니티 — 게시판 5종(📢 공지 · 🏃 정기런·번개 · 🔥 훈련인증·자유 · 🗺️ 코스·대회 · 🎽 장비·질문), 운영진 상단 고정(필독), 정기런·번개 **원클릭 참석/취소·참석자 명단·정원**, 댓글, ❤️ 응원, 카테고리 필터·검색, 글 작성/수정/삭제(작성자 또는 운영진).
- **크루방 캘린더 `/crews/[id]/calendar`**: 크루 일정(정모·번개·훈련·대회·기타) + 대회 참가 + 정기런 월간 달력.
  - **반복 일정**: 일정 추가/수정 시 `반복 안 함 / 매주 / 격주 / 매월` + 반복 종료일(선택) — 캘린더에 모든 회차 표시(수정·삭제는 반복 전체)
  - **정기런 체크박스**: 일정에 🏃 정기런 배지 표시
  - **공유 링크(로그인 없이 보기)**: `🔗 링크 복사` → `/cal/{token}` 공개 페이지(크루 일정·정기런만, 크루원 이름·참가자 명단 등 개인정보 제외 · 운영진이 공유 끄기 가능)
  - **비로그인 간편 참여 체크(RSVP)**: 공유 링크로 들어온 러너가 이번 주(오늘~+6일) 정기런·크루 일정을 보고 **이름(닉네임)만으로 참여 체크** → 현재 참여 인원·닉네임 목록 즉시 표시(내 항목은 ✕ 로 취소). 레이트 리밋(IP 20회/분)·중복 방지(같은 일정·날짜에 같은 닉네임 1회)·기기당 상한이 서버에서 강제되고, 전화번호·이메일은 받지 않습니다(전화번호·이메일처럼 보이는 입력은 거절). 크루장·운영진은 닉네임 옆 ✕ 로 삭제하고, 공유 링크 헤더의 `🙋 참여 체크 받는 중/꺼짐` 으로 받기를 끄고 켤 수 있습니다. (`/api/public/calendar/{token}/rsvps`, `/api/crew/calendar-rsvps`, 056 migration)
  - **공개 화면 → 크루원 유입 CTA**: `/cal/{token}` 과 라이브 응원방 `/live/{key}` 하단에 비로그인 방문자용 "이 크루 참여하기 → / 내 크루 캘린더 무료로 만들기 / 크루원 무료로 시작하기" 안내 카드를 한 줄로 연결(과하지 않게, 로그인한 크루원에겐 숨김). "이 크루 참여하기" 는 `/lounge?tab=crews&crew={id}` 로 들어가 그 크루 소개 모달에서 바로 가입 신청까지 이어집니다.
- **크루방 투표 `/crews/[id]/votes`** (🗳️ 투표 탭): 크루원 누구나 투표 만들기(질문·선택지 2~10개·복수 선택 허용·마감 시각) → 눌러서 투표·선택 변경, 득표 수·비율·투표자 즉시 표시, 작성자·운영진이 마감/다시 열기/삭제.
- **전체 광장 `/lounge`**: 모든 크루원이 함께 쓰는 정보 교류 게시판 — 합동런·교류전 · 대회 정보 · 코스·러닝팁 · 장비 후기 · 자유. 읽기는 누구나, 글·댓글·응원은 로그인한 크루원이면 소속 크루와 무관하게 작성 가능. 작성자 이름 옆에 **소속 크루 배지**가 붙습니다. *(크루방 글은 그 크루 안에서만 보이고, 광장 글만 전체에 공개)*
- **크루원 프로필 카드**: 랭킹·피드·크루방·광장·정기런 참석자 명단에서 **이름을 클릭**하면 모달로 소속 크루·팀(색상)·역할·가민 연동 배지 + 이번 시즌/이번 달 누적 km·총 러닝 횟수·평균 페이스·최근 러닝 기록(가민/직접 구분) + PB(5K·10K·하프·풀코스)·한 줄 소개를 보여 줍니다. 한 줄 소개와 PB는 `/me`의 **내 프로필**에서 본인이 수정합니다.
- **참여 `/login`**: 이름·전화번호 간편 로그인 → 초대 코드로 합류 또는 새 크루 개설(14일 무료 체험).
- **내 기록 `/me`**: [가민 자동 연동] / [가민 연동 해제], 비가민 러너용 수동 기록 등록(룰 자동 적용)과 내 기록.
- **크루 관리 `/crew`** (크루장): 초대 코드, 크루 정보, **월 구독 관리**(요금제 변경·구독 시작·해지 예약/철회), 시즌 참전과 **크루 전용 룰**(인정 종목·최소 거리·일일 상한·주말 배수), 팀 생성과 팀원 배정.
- **플랫폼 관리 `/admin`** (운영자): 전체 크루·구독 현황, 예상 월 구독 매출, 시즌 생성/수정과 기본 룰.

## PWA(홈 화면 앱) 새 버전 자동 반영

- 아이폰 홈 화면에 추가한 웹앱·백그라운드 탭은 다시 열 때 이전 JS 를 메모리에서 그대로 복원해 새 배포가 바로 안 보입니다.
- `GET /api/version` (`Cache-Control: no-store`, `VERCEL_GIT_COMMIT_SHA` / `VERCEL_DEPLOYMENT_ID` 기반 `APP_VERSION`) + `components/version-updater.tsx`
  가 `visibilitychange` · `pageshow` · `focus` · 주기(5분) 마다 서버 버전을 확인합니다.
  - 서버 버전이 바뀌었고 **입력 중인 폼·열린 모달이 없으면** `window.location.reload()` 로 자동 최신 버전
  - 입력 중이거나 모달이 열려 있으면 상단에 **"✨ 새 버전이 있어요 · 새로고침"** 배너로 안내해 적던 내용을 잃지 않게 합니다
  - 직전에 같은 버전으로 새로고침했는데도 또 구버전이면 60초 동안 자동 새로고침을 멈춥니다(무한 새로고침 방지)

## 요금제 · 크루 개설 승인 게이트 · 비밀번호 찾기

- **요금제**: 지금은 모든 크루가 **베이직(무료)** 플랜만 사용합니다. 인원 제한 없음.
  스탠다드·프로는 화면에서 회색 비활성("오픈 예정")으로만 표시하며 금액·월 요금제 문구는 노출하지 않습니다.
- **개설 자동 승인 게이트**: 새 크루는 첫 신청자(크루장, 1명)와 함께 `approval_status = 'pending'`으로 만들어지고
  무작위 크루 코드(영문 대문자+숫자 6자리)가 자동 발급됩니다. 승인 전에는 다른 크루 둘러보기·광장 크루 탐색·대항전
  랭킹·시즌 참전에 노출되지 않습니다. 첫 신청자 포함 **10명**이 크루 코드로 모이면 서버가 자동으로 `approved`로
  전환합니다. (`crew_approval_threshold = 10`, `lib/plans.ts`) 플랫폼 관리자(`/admin`)는 대기 크루 목록과 예외 수동 승인
  버튼을 봅니다. `부스터 러닝크루`는 `approved`로 백필됨.
- **회원가입 정보**: 아이디(이메일 가능)·비밀번호·이름·생년월일(앞 6자리 + 뒷자리 1자리 성별)·연락처(자동 하이픈)·
  이메일(선택)·주소(선택)·개인 PB(5K/10K/하프/풀, 선택). 생년월일·성별·주소·연락처는 본인(`/me`) 전용이며
  공개 API(`/api/members/[id]`·랭킹·크루원 목록·광장·크루방)에 노출하지 않습니다.
- **활동 지역 3단계**: 시/도(17) → 시/군/구 → 메인 활동 장소(수기, 비우면 NULL). 크루 소개는 50자 이내.
- **크루 코드**: 개설 시 서버가 무조건 무작위 자동 발급. 해당 크루 내부(홈 내 크루 카드·크루방·크루 관리)에서만
  표시·복사할 수 있고, 광장 크루 소개 모달·비로그인 랜딩·타 크루 화면에는 보이지 않습니다.
- **로그인**: 아이디 + 비밀번호만 사용합니다. 이름·연락처 입장 UI는 제거했습니다. (`/api/auth/session`은 레거시 API로만 남음)
- **비밀번호 찾기**: `/login` → "비밀번호를 잊으셨나요?" → `/forgot-password` (아이디/이메일 + 이름 + 연락처/이메일 확인)
  → 일회용 토큰(해시 저장, 30분 만료, 1회 사용) → `/reset-password?token=...`에서 새 비밀번호 설정.
  `lib/mailer.ts`가 `RESEND_API_KEY`(또는 `SMTP_URL`)이 있으면 크루원 브랜드 HTML 메일을 발송하고, 미설정이면
  안내 문구를 돌려주며 플랫폼 관리자(`/admin`)가 재설정 링크를 확인·복사해 전달합니다.
- **메일 자동 발송(Resend)**: 가입 이메일 6자리 인증번호(`/api/auth/send-email-code`)와 비밀번호 찾기(`/api/auth/forgot-password`)가
  같은 메일 어댑터를 씁니다.
  - 환경변수: `RESEND_API_KEY` + `MAIL_FROM`(보내는 주소, 예: `"크루원 (CrewOne)" <noreply@crewone.co.kr>`) · `MAIL_REPLY_TO`(선택, 답장 주소) · SMTP 대안은 `SMTP_URL`.
  - `MAIL_FROM` 이 없으면 기본값 `"크루원 (CrewOne)" <onboarding@resend.dev>` — Resend 도메인(crewone.co.kr) 인증 전에는 Resend 계정 이메일로만 발송됩니다.
  - 예전 이름 `CREWHUB_MAIL_FROM` 도 계속 읽습니다(우선순위 `MAIL_FROM` → `EMAIL_FROM` → `CREWONE_MAIL_FROM` → `CREWHUB_MAIL_FROM`).
  - 미설정 시: 가입 인증은 화면에 테스트 인증번호를 표시하고, 비밀번호 찾기는 관리자(`/admin`)가 링크를 전달합니다. 키를 넣는 순간 두 흐름 모두 실제 메일 발송으로 바뀝니다.

## 데이터베이스 — 원스텝(onesteptc.com)과 완전 분리

- 원스텝과 같은 Supabase 프로젝트(`canter official`) 안에 **`crew_*` 테이블만** 따로 만들어 씁니다.
  (`crews`, `crew_subscription_events`, `crew_seasons`, `crew_season_entries`, `crew_teams`, `crew_members`, `crew_garmin_connections`, `crew_mileage_logs`, `crew_posts`, `crew_post_comments`, `crew_post_likes`, `crew_meetup_rsvps`)
  - 크루방: `crew_posts`(공지·정기런·훈련인증·코스·장비 + 모임 일시/장소/페이스/정원), `crew_post_comments`, `crew_post_likes`, `crew_meetup_rsvps`
  - 전체 광장: `crew_lounge_posts`, `crew_lounge_comments`, `crew_lounge_likes`
  - 프로필: `crew_members`의 `bio`, `pb_5k`, `pb_10k`, `pb_half`, `pb_full` 컬럼
- 원스텝의 `members` / `running_league_mileage_logs` / `running_league_*` / `garmin_connections` 등과 FK·트리거·뷰를 공유하지 않습니다.
- 모든 `crew_*` 테이블은 RLS ON + 정책 없음 + `anon/authenticated` REVOKE → 앱 서버(service role)만 접근합니다.
- 스키마: `booster-crew/supabase/001_crew_battle_schema.sql`, `002_crew_room.sql`, `003_member_profiles.sql`, `004_lounge.sql` 이후 번호순 마이그레이션 — 최신은 `056_crew_event_rsvps.sql`(공개 캘린더 비로그인 참여 체크). 모두 재실행 안전.

## 가민 연동 브릿지 (원스텝 OneStep-Coach 와 공유)

1. 크루원 `/me`의 **[가민 자동 연동]** → `https://onesteptc.com/api/garmin/connect?mode=booster&bm=<크루원 id>&bt=<link token>`
2. 가민 OAuth 승인 → `https://onesteptc.com/api/garmin/callback` 이 `mode=booster`를 판별해 원스텝 `garmin_connections`가 아니라 **`crew_garmin_connections`** 에 저장 → 크루원 `/me?garmin=connected` 로 복귀.
3. 가민 활동 웹훅(`https://onesteptc.com/api/garmin/webhook`)이 도착하면,
   - `garmin_connections`(원스텝)에 있으면 → 원스텝 룰대로 원스텝 `mileage_logs` 에 업로드
   - `crew_garmin_connections`(크루원)에 있으면 → **시즌·크루 룰**(인정 종목·최소 거리·일일 인정 상한·주말 보너스 배율)을 적용해 `crew_mileage_logs` 에 동시 자동 업로드 (같은 `garmin_summary_id` 는 유니크 인덱스로 중복 차단)
   - 같은 가민 계정이 양쪽에 연결돼 있으면 **양쪽에 각자의 룰로 동시에** 올라가고, 한쪽에만 연결돼 있으면 그쪽에만 올라갑니다.
4. 크루원에서 [가민 연동 해제]는 `crew_garmin_connections` 행만 지웁니다(가민 등록 해제 X → 원스텝 연동 유지).

원스텝 쪽 설정: Vercel 환경변수 `BOOSTER_SITE_URL=https://crewhub-kr.vercel.app`.

## 환경변수 (Vercel `osa-booster`)

| 이름 | 값 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://cxzaargwfdmwlljhvcel.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | canter official publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | canter official secret key (서버 전용). 앞/뒤를 나눠 보관할 때는 뒷부분을 넣고 `SUPABASE_SERVICE_ROLE_KEY_PREFIX` 에 앞부분을 넣는다 |
| `SUPABASE_SERVICE_ROLE_KEY_PREFIX` | (선택) `SUPABASE_SERVICE_ROLE_KEY` 와 합쳐질 키 앞부분 (`sb_secret_...`) |
| `NEXT_PUBLIC_SITE_URL` | `https://crewone.co.kr` |
| `RESEND_API_KEY` | (선택) Resend API 키 — 가입 인증번호·비밀번호 찾기 메일 자동 발송 |
| `MAIL_FROM` | (선택) 보내는 주소. 도메인 인증 후 `"크루원 (CrewOne)" <noreply@crewone.co.kr>` · 비우면 `onboarding@resend.dev`(Resend 계정 이메일로만 테스트 발송) |
| `MAIL_REPLY_TO` | (선택) 답장 받을 주소 (예: `contact@crewone.co.kr`) |
| `SMTP_URL` | (선택) Resend 대신 SMTP로 발송할 때 (예: `smtps://user:pass@host:465`) |
| `ONESTEP_GARMIN_CONNECT_URL` | `https://onesteptc.com/api/garmin/connect` (기본값 내장) |

## 개발

```bash
cd booster-crew
npm install
npm run dev        # http://localhost:3000
npm run lint
npm run typecheck
npm run build
```

> 이 저장소의 Vercel 프로젝트는 **Root Directory = `booster-crew`** 로 연결돼 있습니다.
> `next.config.ts` 에 `experimental.cpus: 1, workerThreads: false` 를 둔 것은 빌드 머신 메모리 제한에서 페이지 데이터 수집 워커가 OOM 나지 않게 하기 위함입니다.

## 운영자 로그인

- 1호 크루(부스터 러닝크루) 크루장 = 운영자 `이교직` (가입된 전화번호로 `/login` 에서 이름·전화번호 간편 로그인).
- 로그인하면 상단에 `크루 관리`(`/crew`)와 `플랫폼 관리`(`/admin`)가 보입니다.
