# 서버 (Spring Boot + PostgreSQL)

화면의 모의 서버(`frontend/src/lib/mockServer.js`)가 하던 일을 실제 서버로 옮긴 것입니다.
규칙(QR 검증, 시작·종료 이중 인증, 중복 차단, 하루 참여 제한, 연간 한도, 법정 의무 제외, 사진 검토, 대리·일괄 인증, 이상 적립 분류, 취소·환수)이 같습니다.
**규칙을 바꾸면 두 곳을 함께 바꿔 주세요.** 모의 서버는 서버 없이 링크로 시연할 때 씁니다.

모든 데이터는 모의 데이터입니다. 실제 개인정보와 수협 시스템은 쓰지 않습니다.

## 준비물
- Java 21 (Temurin 등)
- PostgreSQL 16 (15 이상이면 됨)
- Maven은 따로 깔지 않아도 VS Code의 Java 확장이나 `mvn` 명령으로 됩니다. 없으면 Maven을 설치하세요.
- VS Code 확장: "Extension Pack for Java", "Spring Boot Extension Pack"

## 1. 데이터베이스 만들기 (처음 한 번)
PostgreSQL을 설치한 뒤 `psql`(또는 pgAdmin)에서:
```sql
CREATE ROLE mileage LOGIN PASSWORD 'mileage';
CREATE DATABASE mileage OWNER mileage;
```
표는 서버가 처음 켜질 때 자동으로 만들고, 모의 데이터도 자동으로 넣습니다.

다른 이름이나 비밀번호를 쓰려면 환경변수로 바꿉니다 (설정 파일에 비밀번호를 적어 올리지 마세요).
`DB_URL`(기본 `jdbc:postgresql://localhost:5432/mileage`), `DB_USER`(기본 `mileage`), `DB_PASSWORD`(기본 `mileage`)

## 2. 서버 켜기
VS Code에서 `backend/src/main/java/kr/hydor/mileage/MileageApplication.java`를 열고 `Run`을 누르거나, 터미널에서:
```bash
cd backend
mvn spring-boot:run
```
`http://localhost:8080/api/health` 를 열어 `{"ok":true,...}`가 나오면 성공입니다.

## 3. 테스트
```bash
cd backend
mvn test
```
테스트는 메모리 DB(H2)로 돌아서 PostgreSQL이 꺼져 있어도 됩니다. 폰과 서버의 QR 계산이 같은지도 확인합니다.

## 정하지 않은 값 (관리자 화면 "적립 기준"에서 바꿈)
| 설정 | 지금 값 | 상태 |
|---|---|---|
| 연간 적립 한도 | 12,000점 | OT 값. 기준 기간은 확인 필요 |
| 하루 참여 프로그램 수 | 3개 | 결정 필요 (0이면 끔) |
| 사진 촬영 제한 시간 | 30초 | 결정 필요 |
| 교육·체험 최소 참여 시간 | 0분 (검사 안 함) | 결정 필요 |
| 위치 정보 사용 | 안 함 | 결정 필요. 지금은 활동 장소로만 판단 |
| 이상 적립 "다른 장소" 간격 | 60분 | 결정 필요 |

## 구조
- `domain/` 표(엔티티)와 저장소: 사용자, 활동, 인증기록(Scan), 마일리지 이력, 사진, 신청, 인증 시도 기록, 설정
- `service/MileageService` 적립 규칙 본체, `PersonalQr` QR 검증, `SeedService` 모의 데이터, `StateService` 화면에 내려줄 전체 상태
- `web/ApiController` 화면이 부르는 API (`/api/...`)

## 베타라서 아직 안 된 것
- 관리자 로그인·권한이 모의입니다 (아무나 관리자 API를 부를 수 있음). 실제 운영 전에 로그인과 권한 검사가 필요합니다.
- 가상 사용자로 바로 로그인하면 서버가 그 폰에 비밀 키를 내려줍니다. 실제로는 본인 확인(문자 인증 등) 뒤에만 내려줘야 합니다.
- AI 사진 판정은 모의입니다 (사용할 AI API 결정 필요). 재사용 의심만 실제로 계산합니다.
- 표 자동 생성(`ddl-auto=update`)은 베타용입니다. 운영 때는 Flyway 같은 마이그레이션 도구로 바꿉니다.
