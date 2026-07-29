# 둘둘 · 다중 모임 PWA

둘둘은 가족, 친구, 동료, 여행 멤버 등 여러 모임의 일정, 참석 응답, 공지, 사진 기록과 쌍둥이 AI 대화를 한곳에서 관리하는 모바일 우선 웹앱입니다.

## 주요 기능

- 한 사람이 여러 모임을 만들고 상단에서 전환
- 1일·7일·30일·무기한 초대 링크
- 모임별 일정과 참석·미정·불참 응답
- 응답하지 않은 모임원을 포함한 정확한 미정 인원수
- 참석 인원수와 참석자 이름 표시
- 4시간 뒤 자동 만료되는 상태 메시지
- 오늘 한 줄, 사진·텍스트 기록
- Gemini와 Llama 동시 답변, 개별 연결 오류 표시
- 빈 AI 입력창, 줄바꿈 유지, 모임별 기록, 한 번에 대화 지우기
- 모임 공지, 읽지 않은 공지 표시, 시스템 알림 요청
- 모임장·운영자 권한, 운영자 지정·해제, 모임원 내보내기
- 관리자 접속 통계
- 관심사와 출발 위치를 이용한 TMAP 장소 추천
- 거리, 예상 이동시간, 날씨가 포함된 클릭형 추천 카드
- 테마, 글자 크기, 시작 탭, 소리·진동 설정
- PWA 설치, 모바일 안전영역, 가로 화면, 핀치 확대 제한
- 모임 가입 여부를 확인하는 사진 파일 접근 보호

## 기술 구성

- React 19
- Next.js App Router 구조
- Vinext + Vite
- Cloudflare Workers
- Cloudflare D1
- Cloudflare R2
- Gemini API
- Groq 또는 OpenRouter의 Llama
- TMAP Open API
- Open-Meteo 날씨 API

## 가장 빠른 Codespaces 실행

Node.js 22.13 이상이 필요합니다.

```bash
npm install
npm run dev
```

정상 실행되면 다음 주소가 표시됩니다.

```text
Local: http://localhost:5173/
```

Codespaces 아래쪽 `포트` 탭에서 `5173`의 파란 주소를 누릅니다. `vite.config.ts`에서 Codespaces 외부 주소를 허용하고 5173 포트를 고정했습니다.

## GitHub Codespaces Secrets

GitHub 저장소의 `Settings → Secrets and variables → Codespaces`에 아래 이름으로 등록합니다.

```text
GEMINI_API_KEY
GROQ_API_KEY
TMAP_APP_KEY
```

선택 설정:

```text
GEMINI_MODEL=gemini-3.6-flash
LLAMA_MODEL=llama-3.3-70b-versatile
OPENROUTER_API_KEY
```

키를 새로 등록하거나 바꾼 뒤에는 Codespace를 완전히 중지한 다음 다시 시작해야 새 환경변수가 들어옵니다. 실제 키는 채팅, README, `.env.example`, GitHub 코드에 적지 않습니다.

## 키 존재 여부 확인

실제 키 내용은 출력하지 않고 존재 여부만 확인합니다.

```bash
test -n "$GEMINI_API_KEY" && echo "Gemini 키 있음" || echo "Gemini 키 없음"
test -n "$GROQ_API_KEY" && echo "Groq 키 있음" || echo "Groq 키 없음"
test -n "$TMAP_APP_KEY" && echo "TMAP 키 있음" || echo "TMAP 키 없음"
```

앱의 AI 탭에서는 Gemini와 Llama 상태를 각각 확인할 수 있습니다. 실제 질문을 한 번 보내면 키 존재 여부뿐 아니라 실제 호출 성공 여부도 확인할 수 있습니다.

## 테스트

```bash
npm run typecheck
npm run test:static
npm run build
npm test
```

정적 기능 테스트는 현재 5개입니다. 상세 결과와 작업 환경 제한은 다음 파일에 있습니다.

- `TEST_REPORT.md`
- `BUILD_STATUS.md`

## 데이터베이스

기본 마이그레이션:

- `drizzle/0000_duldul_multi_group.sql`
- `drizzle/0001_admin_recommendations.sql`

API 라우트는 기존 데이터베이스에도 필요한 열과 테이블을 자동으로 확인해 추가합니다.

주요 테이블:

- `users_v3`: 프로필, 출발 위치, 차량 정보
- `groups_v3`: 모임과 관심사
- `group_members_v3`: 역할, 상태, 접속 통계
- `group_invites_v3`: 초대 링크
- `group_notices_v3`, `notice_reads_v3`: 공지와 읽음 상태
- `events_v3`, `event_responses_v3`: 일정과 참석 응답
- `group_notes_v3`: 오늘 한 줄
- `records_v3`: 사진과 텍스트 기록

## 알림에 관한 중요한 안내

알림 권한을 허용하고 앱이 실행 중이거나 백그라운드에서 새 공지를 감지하면 서비스 워커가 휴대전화 시스템 알림을 요청합니다. 소리와 진동은 휴대전화 설정을 따릅니다.

앱을 완전히 종료하고 화면을 꺼둔 상태에서도 즉시 도착하는 푸시 알림은 공개 배포 주소, Web Push 구독, 푸시 발송 서버와 별도 비밀키 설정이 필요합니다. 현재 소스에는 그 비밀키를 넣지 않았습니다.

## 수정본 ZIP을 기존 Codespaces에 덮어쓰기

1. 수정본 ZIP을 Codespaces 왼쪽 파일 목록으로 끌어다 놓습니다.
2. 새 터미널에서 ZIP 이름에 맞춰 실행합니다.

```bash
unzip -o duldul-gpt-v2-fixed-all.zip
npm install
npm run dev
```

ZIP 안의 파일이 현재 프로젝트에 덮어써집니다. `.git` 폴더와 Codespaces Secrets는 ZIP에 들어 있지 않으므로 그대로 유지됩니다.

변경 내용을 GitHub에 저장하려면:

```bash
git add .
git commit -m "둘둘 통합 수정"
git push
```

## 최신 프로젝트 ZIP 받기

Codespaces 새 터미널에서 실행합니다.

```bash
npm run export:zip
```

왼쪽 파일 목록에 생긴 `duldul-latest.zip`을 마우스 오른쪽 버튼으로 눌러 `Download`를 선택합니다.

## ChatGPT에서 계속 수정하는 가장 안전한 방법

저장소를 공개하거나 API 키를 보여줄 필요가 없습니다.

1. Codespaces에서 `npm run export:zip`
2. 생성된 `duldul-latest.zip` 다운로드
3. 새 채팅에 ZIP 업로드
4. 원하는 수정 목록 전달

지금처럼 최신 ZIP을 올리면 소스 전체를 읽고 수정본 ZIP으로 다시 정리할 수 있습니다. 비밀키는 계속 GitHub Codespaces Secrets에만 보관합니다.
