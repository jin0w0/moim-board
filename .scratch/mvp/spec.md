# 모임보드 MVP 스펙

이 스펙의 원본은 [`prd.md`](../../prd.md)이고, 세부 규칙은 PRD 5절에 있습니다. 용어는 [`GLOSSARY.md`](../../GLOSSARY.md)를, 신원 모델의 근거는 [`docs/adr/0001`](../../docs/adr/0001-room-scoped-identity-without-accounts.md)를 따릅니다. 이 파일은 규칙을 다시 적지 않고 구현 순서와 공통 지침만 담습니다.

## 공통 지침 (모든 이슈)

- **Next.js 16.5**: 학습 데이터와 API가 다를 수 있습니다. Route Handler, 쿠키, 동적 params 등을 쓰기 전에 `node_modules/next/dist/docs/`의 해당 문서를 먼저 읽으세요(`AGENTS.md` 참고).
- 코드의 이름은 GLOSSARY의 영문 용어(Room, Participant, Slot, Availability, BestWindow, Task, Assignee, TaskStatus)를 따릅니다. _Avoid_ 목록에 있는 말은 쓰지 않습니다.
- 모든 날짜와 시각은 KST 기준으로 계산합니다. 서버(Vercel)는 UTC로 동작하므로 "오늘" 판정과 날짜 직렬화에 주의하세요.
- 입력 검증 규칙은 한 모듈에 모아 두고 서버와 클라이언트가 함께 씁니다.
- 순수 도메인 로직(입장 규칙, 최적 시간 계산)은 Vitest로 **테스트를 먼저** 작성합니다.

## 이슈 목록과 의존 관계

| # | 이슈 | 선행 이슈 |
|---|------|-----------|
| 01 | [기반 설정: Drizzle + Neon + Vitest](issues/01-foundation-db-and-test-setup.md) | — |
| 02 | [방 생성과 공유 링크](issues/02-create-room.md) | 01 |
| 03 | [입장 규칙 도메인 로직 (TDD)](issues/03-entry-rules-domain.md) | 01 |
| 04 | [입장 API, 세션 쿠키, 입장 UI](issues/04-entry-api-and-session.md) | 02, 03 |
| 05 | [최적 시간 계산 도메인 로직 (TDD)](issues/05-best-window-domain.md) | 01 |
| 06 | [가능 시간 입력 그리드와 저장](issues/06-availability-input.md) | 04 |
| 07 | [히트맵, 슬롯 상세, 최적 시간 표시](issues/07-heatmap-and-best-windows.md) | 05, 06 |
| 08 | [할 일 등록과 목록](issues/08-task-create-and-list.md) | 04 |
| 09 | [할 일 상태 순환과 삭제](issues/09-task-status-and-delete.md) | 08 |
| 10 | [데모 방 시드 스크립트](issues/10-demo-seed.md) | 07, 09 |
| 11 | [Vercel 배포와 PRD URL 기입](issues/11-deploy.md) | 10 |

02, 03, 05는 01이 끝나면 동시에 진행할 수 있습니다. 06~07과 08~09도 04가 끝나면 서로 독립적으로 진행할 수 있습니다.
