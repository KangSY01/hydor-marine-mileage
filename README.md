# 해양안전 마일리지 (팀 휘도르)

해양안전 마일리지 앱 서비스 기획 공모전 베타 버전입니다. 모든 데이터는 모의 데이터이며, 실제 개인정보와 수협 시스템은 쓰지 않습니다.

## 폴더
- `frontend/` 화면 (React + Vite, 모바일 웹앱). 실행 방법은 `frontend/README.md`
- `backend/` 서버 (Java Spring Boot + PostgreSQL). 실행 방법은 `backend/README.md`

서버 없이 화면만 켜면(`npm run dev`) 화면 안의 모의 서버로 동작하고, 서버와 함께 켜면(`npm run dev:server`) 휴대폰과 PC가 같은 데이터를 봅니다.

## VS Code에서 처음 실행하는 순서
1. Java 21, PostgreSQL, Node.js 20 이상을 설치합니다.
2. `backend/README.md`대로 데이터베이스를 만들고 서버를 켭니다.
3. `frontend/README.md`의 "서버와 함께 실행하기"대로 화면을 켭니다.
