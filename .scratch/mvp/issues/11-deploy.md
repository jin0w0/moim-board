# 11. Vercel 배포와 PRD URL 기입

Status: ready-for-human
Blocked by: 10

## 배경

Vercel과 Neon 계정 작업이 필요해서 사람이 직접 진행해야 합니다. 코드 쪽 준비는 에이전트가 도울 수 있습니다.

## 할 일

- Neon에 프로덕션 DB(또는 브랜치)를 만들고 마이그레이션을 적용합니다.
- Vercel 프로젝트를 연결하고 환경변수 `DATABASE_URL`과 `SESSION_SECRET`(충분히 긴 무작위 값)을 설정합니다.
- 프로덕션 `DATABASE_URL`로 `npm run seed:demo`를 실행해 데모 방을 만듭니다.
- PRD 7절의 **배포 URL**과 **데모 방 URL**을 실제 값으로 채웁니다.

## 수용 기준

- [ ] 시크릿 창에서 배포 URL로 들어가 PRD 7절의 테스트 방법 1~3을 끝까지 수행할 수 있다.
- [ ] 휴대폰 브라우저에서도 입장, 가능 시간 입력, 할 일 등록이 동작한다.
- [ ] 저장소에 비밀값이 커밋되지 않았다.
