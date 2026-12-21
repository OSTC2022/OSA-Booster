# OSA-Booster → 크루허브 (CrewHub)

러닝 크루들이 모여 겨루는 **크루허브(CrewHub)** — 크루대항전·크루 월 구독·가민 자동 인증 플랫폼입니다.
Vercel 프로젝트 `osa-booster` (`https://osa-booster.vercel.app`)로 배포됩니다.

## 폴더 구조

| 경로 | 설명 |
| --- | --- |
| `booster-crew/` | **현재 운영 중인 크루허브 앱** (Next.js 16 App Router + Tailwind 4 + Supabase). Vercel Root Directory = `booster-crew` |
| `OneStep-Coach-main/` | 2026-08 이전 부스터 러닝크루 시절의 원스텝 앱 스냅샷(보관용, 배포에 쓰지 않음) |

## 크루허브 앱 한눈에

- **1호 크루** `부스터 러닝크루`가 기본 시드로 들어 있고, 다른 크루는 초대 코드/새 크루 만들기로 합류합니다.
- **크루대항전 보드 `/`**: 크루 간 총 누적 거리 랭킹 + 1인당 평균 거리 랭킹, 개인 TOP 5, 최근 러닝 피드(⌚ 가민 자동 인증 / ✍️ 직접 입력 배지).
- **크루 페이지 `/crews/[id]`**: 크루 내부 A팀 vs B팀 팀전, 크루원 랭킹, 최근 피드.
- **크루방 `/crews/[id]/room`** *(해당 크루 크루원 전용 — 글·댓글·참석뿐 아니라 보기도 크루원만)*: 크루별 카페형 커뮤니티 — 게시판 5종(📢 공지 · 🏃 정기런·번개 · 🔥 훈련인증·자유 · 🗺️ 코스·대회 · 🎽 장비·질문), 운영진 상단 고정(필독), 정기런·번개 **원클릭 참석/취소·참석자 명단·정원**, 댓글, ❤️ 응원, 카테고리 필터·검색, 글 작성/수정/삭제(작성자 또는 운영진).
- **전체 광장 `/lounge`**: 모든 크루원이 함께 쓰는 정보 교류 게시판 — 합동런·교류전 · 대회 정보 · 코스·러닝팁 · 장비 후기 · 자유. 읽기는 누구나, 글·댓글·응원은 로그인한 크루원이면 소속 크루와 무관하게 작성 가능. 작성자 이름 옆에 **소속 크루 배지**가 붙습니다. *(크루방 글은 그 크루 안에서만 보이고, 광장 글만 전체에 공개)*
- **크루원 프로필 카드**: 랭킹·피드·크루방·광장·정기런 참석자 명단에서 **이름을 클릭**하면 모달로 소속 크루·팀(색상)·역할·가민 연동 배지 + 이번 시즌/이번 달 누적 km·총 러닝 횟수·평균 페이스·최근 러닝 기록(가민/직접 구분) + PB(5K·10K·하프·풀코스)·한 줄 소개를 보여 줍니다. 한 줄 소개와 PB는 `/me`의 **내 프로필**에서 본인이 수정합니다.
- **참여 `/login`**: 이름·전화번호 간편 로그인 → 초대 코드로 합류 또는 새 크루 개설(14일 무료 체험).
- **내 기록 `/me`**: [가민 자동 연동] / [가민 연동 해제], 비가민 러너용 수동 기록 등록(룰 자동 적용)과 내 기록.
- **크루 관리 `/crew`** (크루장): 초대 코드, 크루 정보, **월 구독 관리**(요금제 변경·구독 시작·해지 예약/철회), 시즌 참전과 **크루 전용 룰**(인정 종목·최소 거리·일일 상한·주말 배수), 팀 생성과 팀원 배정.
- **플랫폼 관리 `/admin`** (운영자): 전체 크루·구독 현황, 예상 월 구독 매출, 시즌 생성/수정과 기본 룰.

## 월 구독 요금제 (1단계 — 상태 관리)

| 플랜 | 월 요금 | 정원 |
| --- | --- | --- |
| 베이직 | 29,000원 | 크루원 30명 |
| 스탠다드 | 49,000원 | 크루원 100명 |
| 프로 | 79,000원 | 무제한 |

- 새 크루는 14일 무료 체험(`trialing`)으로 시작합니다. 온라인 카드 결제(PG) 연동은 2단계이며, 지금은 플랜·구독 상태·해지 예약/철회·구독 이력(`crew_subscription_events`)을 관리합니다.

## 데이터베이스 — 원스텝(onesteptc.com)과 완전 분리

- 원스텝과 같은 Supabase 프로젝트(`canter official`) 안에 **`crew_*` 테이블만** 따로 만들어 씁니다.
  (`crews`, `crew_subscription_events`, `crew_seasons`, `crew_season_entries`, `crew_teams`, `crew_members`, `crew_garmin_connections`, `crew_mileage_logs`, `crew_posts`, `crew_post_comments`, `crew_post_likes`, `crew_meetup_rsvps`)
  - 크루방: `crew_posts`(공지·정기런·훈련인증·코스·장비 + 모임 일시/장소/페이스/정원), `crew_post_comments`, `crew_post_likes`, `crew_meetup_rsvps`
  - 전체 광장: `crew_lounge_posts`, `crew_lounge_comments`, `crew_lounge_likes`
  - 프로필: `crew_members`의 `bio`, `pb_5k`, `pb_10k`, `pb_half`, `pb_full` 컬럼
- 원스텝의 `members` / `running_league_mileage_logs` / `running_league_*` / `garmin_connections` 등과 FK·트리거·뷰를 공유하지 않습니다.
- 모든 `crew_*` 테이블은 RLS ON + 정책 없음 + `anon/authenticated` REVOKE → 앱 서버(service role)만 접근합니다.
- 스키마: `booster-crew/supabase/001_crew_battle_schema.sql`, `002_crew_room.sql`, `003_member_profiles.sql`, `004_lounge.sql` (재실행 안전, 원스텝 저장소 `supabase/add-crew-hub-*.sql` 과 동일).

## 가민 연동 브릿지 (원스텝 OneStep-Coach 와 공유)

1. 크루허브 `/me`의 **[가민 자동 연동]** → `https://onesteptc.com/api/garmin/connect?mode=booster&bm=<크루원 id>&bt=<link token>`
2. 가민 OAuth 승인 → `https://onesteptc.com/api/garmin/callback` 이 `mode=booster`를 판별해 원스텝 `garmin_connections`가 아니라 **`crew_garmin_connections`** 에 저장 → 크루허브 `/me?garmin=connected` 로 복귀.
3. 가민 활동 웹훅(`https://onesteptc.com/api/garmin/webhook`)이 도착하면,
   - `garmin_connections`(원스텝)에 있으면 → 원스텝 룰대로 원스텝 `mileage_logs` 에 업로드
   - `crew_garmin_connections`(크루허브)에 있으면 → **시즌·크루 룰**(인정 종목·최소 거리·일일 인정 상한·주말 보너스 배율)을 적용해 `crew_mileage_logs` 에 동시 자동 업로드 (같은 `garmin_summary_id` 는 유니크 인덱스로 중복 차단)
   - 같은 가민 계정이 양쪽에 연결돼 있으면 **양쪽에 각자의 룰로 동시에** 올라가고, 한쪽에만 연결돼 있으면 그쪽에만 올라갑니다.
4. 크루허브에서 [가민 연동 해제]는 `crew_garmin_connections` 행만 지웁니다(가민 등록 해제 X → 원스텝 연동 유지).

원스텝 쪽 설정: Vercel 환경변수 `BOOSTER_SITE_URL=https://osa-booster.vercel.app`.

## 환경변수 (Vercel `osa-booster`)

| 이름 | 값 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://cxzaargwfdmwlljhvcel.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | canter official publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | canter official secret key (서버 전용). 앞/뒤를 나눠 보관할 때는 뒷부분을 넣고 `SUPABASE_SERVICE_ROLE_KEY_PREFIX` 에 앞부분을 넣는다 |
| `SUPABASE_SERVICE_ROLE_KEY_PREFIX` | (선택) `SUPABASE_SERVICE_ROLE_KEY` 와 합쳐질 키 앞부분 (`sb_secret_...`) |
| `NEXT_PUBLIC_SITE_URL` | `https://osa-booster.vercel.app` |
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
