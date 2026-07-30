# 둘둘 전체 작업 인수인계 기록

## 프로젝트
- GitHub 저장소: duldul-gpt-v2
- Codespaces: organic giggle
- 개발 포트: 5173
- 임시 테스트 주소:
  https://organic-giggle-qv9v6vvr644924vrw-5173.app.github.dev/

## 현재까지 완료
- GitHub main 브랜치에 Work 통합 수정본 반영
- Gemini 모델 gemini-3.6-flash 적용
- Gemini 답변 잘림 수정
- Groq Llama 응답 연결
- 약속 참석 버튼 확인
- 공지 작성과 목록 표시 확인
- 모바일 화면 수정본 반영
- 푸시 구독 및 web-push 관련 코드 추가
- VAPID 키 생성
- 실제 Gemini, Groq, VAPID 값은 .dev.vars에 저장
- Cloudflare와 GitHub 저장소 연결
- Cloudflare 빌드 스크립트 실행 권한 수정
- Cloudflare 빌드는 성공했으나 R2 활성화·결제 단계에서 정식 배포 보류

## 아직 확인하거나 마무리할 항목
- Cloudflare 정식 공개 배포
- D1 공용 데이터베이스 실제 운영 연결
- R2 사진 저장 기능 또는 R2 없는 구성 확정
- 배포 서버에 Gemini, Groq, VAPID Secrets 등록
- 여러 휴대폰에서 약속·참석·공지 공용 공유 시험
- 백그라운드 푸시 알림 실제 시험
- PWA 설치와 재접속 데이터 유지 시험

## 사용자의 불만과 다음 작업 원칙
- 확인 절차를 너무 오래 반복하지 말 것
- 로그인과 API 키 등록을 여러 번 다시 시키지 말 것
- 한 번에 가능한 작업은 한 번에 처리할 것
- 기존에 정상 작동하는 기능을 다시 만들거나 임의로 바꾸지 말 것
- 가짜 성공, 가짜 데이터, 화면만 비슷한 데모를 만들지 말 것
- 작업 시작 전에 필요한 조건을 한 번에 점검할 것
- 막히는 조건이 있으면 초기에 한 번에 알릴 것
- 사용자는 개발자가 아니므로 가장 짧고 쉬운 경로로 안내할 것
- 현재 작동하는 상태를 먼저 보존한 뒤 수정할 것
- 비밀키를 다시 요구하기 전에 .dev.vars와 배포 Secrets 존재 여부부터 확인할 것

## 다시 실행
PORT=5173 npm run dev

## 중요 보안
이 개인용 ZIP에는 .dev.vars의 실제 비밀값이 포함되어 있다.
GitHub, 친구, 공개 사이트, 공개 채팅에 업로드하지 않는다.
공개 배포에는 비밀값을 서버 Secrets로 옮기고 .dev.vars를 제거한다.
