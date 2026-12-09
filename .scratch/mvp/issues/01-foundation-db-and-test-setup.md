# 01. 기반 설정: Drizzle + Neon + Vitest

Status: ready-for-agent
Blocked by: —

## 배경

이후 모든 이슈가 DB 스키마와 테스트 환경을 전제로 합니다. `@neondatabase/serverless`와 `nanoid`는 이미 설치되어 있습니다.

## 할 일

- `drizzle-orm`, `drizzle-kit`, `vitest`를 설치하고 `npm run test`, `npm run db:generate`, `npm run db:migrate` 스크립트를 추가합니다.
- 환경변수 `DATABASE_URL`, `SESSION_SECRET`을 쓰고, `.env.example`에 키 이름만 적습니다(`.env*`는 커밋하지 않습니다).
- 스키마를 정의하고 첫 마이그레이션을 만듭니다. 제안하는 테이블 구성은 다음과 같습니다(필드명은 조정해도 됩니다).
  - `rooms`: id(nanoid 10자, PK), title, candidate_dates(date[]), start_minute, end_minute(0~1440, 30의 배수), created_at
  - `participants`: id, room_id(FK), nickname, pin_hash, failed_attempts, locked_until, created_at. **(room_id, nickname)에 unique 제약**을 겁니다.
  - `availabilities`: participant_id(FK), date, start_minute. 복합 PK로 둡니다.
  - `tasks`: id, room_id(FK), content, assignee_id(FK → participants), due_date(nullable date), status(`todo`/`doing`/`done`), created_at, updated_at
- DB 클라이언트 모듈을 하나 둡니다(서버 전용).
- Vitest가 `npm run test`로 실행되는지 확인하는 샘플 테스트를 하나 만듭니다.

## 수용 기준

- [ ] 마이그레이션을 Neon 개발 DB에 적용하면 4개 테이블이 생성된다.
- [ ] `npm run test`가 통과한다.
- [ ] `npm run build`와 `npm run lint`가 통과한다.
