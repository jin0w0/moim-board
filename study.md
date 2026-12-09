# ② 스터디 문서: 모임보드 (MoimBoard)

> **작성일:** 2026-12-09
> **관련 문서:** [기획 문서(PRD)](prd.md) · [용어집](GLOSSARY.md) · [ADR](docs/adr/) · [회고 문서](retrospective.md)

모임보드를 구현하면서 처음 접했거나 정확히 알지 못했던 내용을 주제별로 정리했습니다. 주제마다 **몰랐던 점 → 공부한 자료와 방법 → 서비스에 적용한 과정 → 결과** 순서로 씁니다.

---

## 1. Next.js 16.5 App Router와 `cacheComponents`

### 몰랐던 점
* 이 프로젝트의 Next.js 16.5는 그동안 알던 버전과 API·규칙이 다릅니다. 기억에 의존해 코드를 쓰면 빌드 오류나 잘못된 캐싱이 생길 수 있습니다.
* `cacheComponents`를 켜면 기본적으로 페이지를 미리 렌더링하려 합니다. 그래서 요청마다 달라지는 데이터를 어디서 읽어야 하는지 정확히 알아야 했습니다. 이런 데이터에는 동적 `params`, 쿠키, DB 조회, 현재 시각이 있습니다.
* 페이지의 `params`가 Promise이고, 라우트 타입을 `PageProps<"/room/[roomId]">`, `RouteContext<"/api/...">` 같은 전역 헬퍼로 쓴다는 점도 몰랐습니다.
* 쿠키는 렌더링 중에는 읽기만 할 수 있습니다. 설정과 삭제는 Route Handler나 Server Function에서만 됩니다.

### 공부한 자료와 방법
* 설치된 패키지에 들어 있는 공식 문서 `node_modules/next/dist/docs/`를 기준으로 삼았습니다. 웹 검색 결과는 대부분 이전 버전 기준이어서 우선순위를 낮췄습니다.
  * `app/api-reference/config/next-config-js/cacheComponents.md`
  * `app/api-reference/file-conventions/route.md`, `dynamic-routes.md`
  * `app/api-reference/config/typescript.md` (라우트 타입 헬퍼)
* 저장소의 [AGENTS.md](AGENTS.md)에 "코드를 쓰기 전에 설치된 문서를 먼저 읽는다"는 규칙을 두고, 각 티켓에도 같은 안내를 넣었습니다.

### 적용 과정
* 방 화면([app/room/[roomId]/page.tsx](app/room/[roomId]/page.tsx))은 바깥 껍데기만 정적으로 두었습니다. `params`, 쿠키, DB, 시계를 읽는 부분은 모두 `<Suspense>` 안의 비동기 컴포넌트로 옮겼습니다.
* 애플리케이션 모듈이 시계를 읽기 전에 `await io()`를 호출해, 이 부분이 요청마다 실행된다는 것을 Next.js에 알립니다.
* 입장, 나가기, 참여자 삭제처럼 쿠키를 바꾸는 동작은 모두 Route Handler(`app/api/rooms/...`)에서 처리합니다. 공통 쿠키 함수는 [lib/server/session.ts](lib/server/session.ts)에 모았습니다.
* `next build`가 환경변수 없이도 성공하도록, DB 연결 객체는 처음 쓰는 순간에 만들게 했습니다([lib/server/board.ts](lib/server/board.ts)).

### 결과
* 방 화면은 요청마다 최신 데이터를 보여 주고, 첫 화면 껍데기는 즉시 표시됩니다.
* 빌드와 Vercel 배포가 환경변수 유무와 관계없이 안정적으로 동작합니다.

---

## 2. 서버리스 Postgres(Neon)와 Drizzle ORM

### 몰랐던 점
* Neon의 `@neondatabase/serverless` 드라이버는 연결 방식이 둘입니다. HTTP 방식은 요청 한 번에 쿼리를 보내고, WebSocket 방식(`Pool`)은 기존 Postgres처럼 연결을 유지합니다.
* 두 방식은 트랜잭션 동작이 다릅니다. 한 트랜잭션 안에서 앞의 결과를 보고 다음 쿼리를 정하는 대화형 트랜잭션을 쓰려면 WebSocket 방식이 필요했습니다.
* Drizzle의 스키마 → 마이그레이션 SQL 생성 → 적용 흐름도 처음 써 봤습니다.

### 공부한 자료와 방법
* Neon 서버리스 드라이버 문서와 Drizzle ORM 문서를 읽었습니다. 특히 Drizzle의 `neon-serverless` 어댑터, `drizzle-kit generate`, migrator 부분을 봤습니다.
* 실제 코드에서 `db.transaction` 콜백 안의 쿼리가 결과에 따라 분기하는지 확인하며 드라이버를 골랐습니다.

### 적용 과정
* 프로덕션 연결은 WebSocket `Pool` + `drizzle-orm/neon-serverless`로 구성했습니다([lib/server/production-board.ts](lib/server/production-board.ts)). 테스트용 PGlite와 트랜잭션 의미를 맞추기 위해서입니다.
* 스키마는 [lib/db/schema.ts](lib/db/schema.ts) 한 곳에서만 정의합니다. `npm run db:generate`로 [drizzle/](drizzle/) 폴더에 SQL을 만들고 `npm run db:migrate`로 Neon에 적용합니다.
* 데이터 표현 방식은 다음처럼 정했습니다.
  * 날짜: `"YYYY-MM-DD"` 문자열
  * 시각: 자정부터 센 분(정수)
  * 후보 날짜: Postgres `date[]` 배열

### 결과
* 마이그레이션 4개(rooms, participants, tasks, availabilities)로 스키마를 관리합니다.
* 같은 마이그레이션 파일이 테스트(PGlite)와 프로덕션(Neon)에 똑같이 적용됩니다.

---

## 3. 계정 없는 신원: PIN 해시, 서명 쿠키, 잠금

### 몰랐던 점
* 회원가입 없이 본인을 확인하려면 비밀값을 안전하게 저장하고, 위조할 수 없는 세션을 만들어야 합니다.
  * 4자리 PIN은 경우의 수가 1만 개뿐이라 해시만으로는 무차별 대입을 막기 어렵습니다.
  * 쿠키에 참여자 ID만 넣으면 누구나 값을 바꿔 다른 사람 행세를 할 수 있습니다.
* 문자열을 `===`로 비교하면 실행 시간 차이로 정보가 새는 타이밍 공격이 가능하다는 것을 이번에 알았습니다.

### 공부한 자료와 방법
* Node.js `crypto` 문서를 읽었습니다(`scrypt`, `createHmac`, `randomBytes`, `timingSafeEqual`).
* MDN의 쿠키 속성 문서(`HttpOnly`, `Secure`, `SameSite`)를 읽었습니다.
* 대안을 비교한 결과를 [ADR 0001](docs/adr/0001-room-scoped-identity-without-accounts.md)에 남겼습니다. 비교한 대안은 OAuth, 닉네임만 사용, 닉네임 + PIN입니다.

### 적용 과정
* [lib/moim/credentials.ts](lib/moim/credentials.ts)
  * PIN은 참여자마다 다른 랜덤 salt를 붙인 scrypt 해시로 저장합니다.
  * 세션 토큰은 `참여자ID.HMAC-SHA256(참여자ID)` 형식입니다.
  * 해시와 서명 검증에는 모두 `timingSafeEqual`을 씁니다.
* 쿠키는 방마다 `moim_session_<roomId>` 이름으로 두고, `httpOnly`·`secure`·`sameSite=lax`·7일 유효로 설정합니다.
* PIN 잠금
  * 참여자별로 연속 5회 실패하면 5분 동안 잠급니다([lib/moim/entry-policy.ts](lib/moim/entry-policy.ts)).
  * 실패 횟수 증가와 잠금은 조건부 `UPDATE` 한 문장으로 처리해, 동시 요청이 와도 횟수가 어긋나지 않게 했습니다.
  * 잠긴 동안에는 맞는 PIN도 거절하고, HTTP 429와 `Retry-After` 헤더로 남은 시간을 알려 줍니다.
* 방 ID는 nanoid 10자로 만들어 추측할 수 없게 했습니다.

### 결과
* 입장 화면에서 PIN이 틀리면 남은 시도 횟수를 보여 주고, 5회째에 잠금과 해제 시각을 표시합니다. 배포 환경에서 확인했습니다.
* 삭제된 참여자의 쿠키가 다른 기기에 남아 있어도 서버가 관람자로 판정합니다.

---

## 4. 동시성: 행 잠금과 경쟁 상태

### 몰랐던 점
* 다음과 같은 "확인 후 쓰기" 로직은 요청 두 개가 동시에 들어오면 규칙이 깨질 수 있습니다.
  * "참여자가 30명 미만이면 추가"
  * "후보 날짜가 2개 이상이면 삭제"
  * "담당 할 일이 없으면 참여자 삭제"
* 테스트용 PGlite는 트랜잭션을 하나씩 순서대로 실행합니다. 그래서 테스트가 통과해도 실제 DB에서 행 잠금이 제대로 동작하는지는 증명되지 않습니다.

### 공부한 자료와 방법
* PostgreSQL 공식 문서에서 `SELECT … FOR UPDATE`(명시적 행 잠금), unique 제약, `ON CONFLICT DO NOTHING`, 외래 키 위반 오류 코드를 공부했습니다.
* 기능마다 "두 사람이 동시에 누르면 어떻게 되는가"를 스펙에 먼저 적고 구현했습니다.

### 적용 과정
* **방 인원 상한(30명):** 방 행을 `FOR UPDATE`로 잠근 트랜잭션 안에서 인원을 세고 추가합니다.
* **같은 닉네임 동시 입장:** `onConflictDoNothing`으로 한쪽만 생성되게 하고, 경쟁에서 진 요청은 기존 참여자의 PIN으로 다시 판정합니다.
* **후보 날짜 추가·삭제:** `withLockedRoom` 헬퍼로 방 행을 잠근 상태에서 개수(최대 7개, 최소 1개)를 확인합니다([lib/moim/rooms.ts](lib/moim/rooms.ts)).
* **참여자 삭제:** 스키마에 cascade를 넣지 않고, 한 트랜잭션 안에서 가능 시간 → 참여자 순서로 지웁니다. 확인 직후 다른 사람이 할 일을 배정해 외래 키 위반이 나면, 그 오류를 `has_tasks` 응답으로 바꿉니다.
* **할 일 상태 변경:** 의도적으로 "마지막에 저장한 쪽이 이긴다(last write wins)"로 정했습니다.

### 결과
* 동시성 규칙을 모두 코드로 반영했습니다.
* 다만 PGlite 테스트로는 원자성만 확인할 수 있습니다. 실제 잠금 동작은 Neon에서만 의미가 있고, 자동 테스트로 검증하지 못했습니다([회고](retrospective.md) 참고).

---

## 5. 시간 다루기: KST 고정과 주입 가능한 시계

### 몰랐던 점
* 서버(Vercel)는 UTC로, 브라우저는 사용자 지역 시간으로 동작합니다. 그래서 "오늘"이 서로 다르게 계산될 수 있습니다.
* `new Date()`를 코드 곳곳에서 직접 부르면, 테스트에서 "지난 날짜 거절"이나 "5분 뒤 잠금 해제"를 재현할 수 없습니다.

### 공부한 자료와 방법
* MDN의 `Date` 문서와 `toISOString` 동작을 확인했습니다.
* 한국은 일광 절약 시간제가 없어 UTC+9로 고정이라는 점을 확인했습니다.

### 적용 과정
* [lib/moim/time.ts](lib/moim/time.ts)
  * KST를 고정 오프셋(+9시간)으로 계산합니다.
  * 시간 계산 함수는 현재 시각을 인자로 받는 순수 함수로 만들었습니다. 같은 함수를 서버와 클라이언트가 함께 씁니다.
* 애플리케이션 모듈은 `Deps.clock`으로 시계를 주입받습니다.
  * 테스트는 2026-03-02 10:00 KST에 고정한 시계를 쓰고, `clock.advance()`로 시간을 앞으로 돌립니다([test/harness.ts](test/harness.ts)).

### 결과
* 지난 날짜 거절, PIN 잠금 해제, 마감일 지남 강조를 모두 테스트로 검증했습니다.
* 시간 범위는 화면에 "(한국 시간)"으로 표시해 혼동을 줄였습니다.

---

## 6. 테스트 전략: 단일 테스트 경계와 PGlite

### 몰랐던 점
* 함수마다 단위 테스트를 만들면 내부 구조를 바꿀 때마다 테스트도 함께 깨집니다.
* 반대로 DB를 mock하면 unique 제약이나 외래 키처럼 실제 Postgres에서만 일어나는 동작을 검증할 수 없습니다.

### 공부한 자료와 방법
* 다음 개념을 공부했습니다.
  * 깊은 모듈(deep module): John Ousterhout, *A Philosophy of Software Design*에서 나온 개념으로, 작은 인터페이스 뒤에 많은 기능을 숨기는 모듈입니다.
  * TDD의 red-green-refactor 흐름
* PGlite(WebAssembly로 만든 인메모리 Postgres) 문서를 읽고, Drizzle과 연결하는 방법(`drizzle-orm/pglite`, migrator)을 익혔습니다.

### 적용 과정
* 서비스 로직을 [lib/moim/](lib/moim/) 애플리케이션 모듈 하나로 모으고, `createMoimBoard(deps)`가 반환하는 공개 함수만 테스트 대상으로 삼았습니다.
* 테스트는 유스케이스로 상태를 만들고 다른 유스케이스(주로 `getRoomView`)의 결과로 확인합니다. DB 행을 직접 조회하지 않습니다.
  * 예: "4명이 14:00~15:30에 가능하다고 저장하면 Top 1이 그 1.5시간 구간이다"
* 테스트마다 새 PGlite 인스턴스에 실제 마이그레이션을 적용합니다. Neon 접속 없이 오프라인으로 돌아갑니다.

### 결과
* 테스트 파일 10개, **테스트 169개가 모두 통과**합니다(2026-12-09 기준, `npm test`).
* 공통 HTTP 변환 헬퍼 도입, 시간·정책 모듈 분리 같은 리팩터링을 테스트 수정 없이 여러 번 진행할 수 있었습니다.

---

## 7. 기획·설계 방법: 용어집, ADR, 세로 슬라이스 티켓

### 몰랐던 점
* 같은 개념을 "모임/방/그룹", "가능 시간/일정/응답"처럼 여러 말로 부르면 코드, 화면 문구, 문서가 서로 어긋납니다.
* 티켓을 화면·API·DB 같은 계층별로 나누면, 마지막 티켓이 끝날 때까지 실제로 동작하는 기능이 하나도 없습니다.

### 공부한 자료와 방법
* 도메인 주도 설계(DDD)의 유비쿼터스 언어 개념을 공부했습니다.
* 결정 기록 방식인 ADR(Architecture Decision Record)의 형식을 익혔습니다.
* 세로 슬라이스(vertical slice) 방식을 공부했습니다. 한 기능을 화면부터 DB까지 끝까지 관통하도록 잘라 티켓 하나로 만드는 방식입니다.

### 적용 과정
* [GLOSSARY.md](GLOSSARY.md)에 용어마다 정의와 "쓰지 말 말(Avoid)"을 적었습니다. 코드 주석과 UI 문구도 이 용어로 통일했습니다.
* 되돌리기 어려운 결정 두 가지를 ADR로 남겼습니다.
  * [ADR 0001](docs/adr/0001-room-scoped-identity-without-accounts.md): 계정 없이 방 단위 신원을 쓴다
  * [ADR 0002](docs/adr/0002-all-participants-have-equal-authority.md): 방장 없이 모든 참여자가 같은 권한을 가진다
* 처음 만든 티켓 11개에는 설정만 하는 티켓과 계산 로직만 만드는 티켓이 섞여 있었습니다. 이를 세로 슬라이스 티켓 11개로 다시 썼습니다([.scratch/mvp/issues/](.scratch/mvp/issues/)).
  * 첫 배포를 02번 티켓으로 앞당겨, 이후 모든 기능을 배포 환경에서 확인할 수 있게 했습니다.

### 결과
* MVP 티켓 11개와 방 수정 기능 티켓 4개가 모두 완료(`resolved`)되었습니다.
* 티켓마다 자동 테스트와 배포 환경의 브라우저 확인 기록이 남아 있습니다.

---

## 8. 배포: Vercel과 환경변수

### 몰랐던 점
* 비밀값(DB 접속 문자열, 세션 서명 키)을 저장소에 넣지 않으면서 로컬, 빌드, 프로덕션에 각각 전달하는 방법을 정확히 몰랐습니다.

### 공부한 자료와 방법
* Vercel 프로젝트 환경변수 설정 문서를 읽었습니다.
* Node.js의 `--env-file-if-exists` 옵션을 공부했습니다.

### 적용 과정
* [.env.example](.env.example)에는 변수 이름만 두고, 실제 값은 `.env.local`(git 제외)과 Vercel 환경변수에만 둡니다.
* 마이그레이션과 데모 시드 스크립트는 `node --env-file-if-exists=.env.local --import tsx`로 실행합니다. 덕분에 앱과 같은 DB 연결 코드를 재사용합니다.

### 결과
* 배포 URL: https://moim-board-mocha.vercel.app/
* 데모 방: https://moim-board-mocha.vercel.app/room/jE64AuxBU3
  * 프로덕션 DB에 `seed:demo`로 만들었고, 가상 참여자 5명이 들어 있습니다.
