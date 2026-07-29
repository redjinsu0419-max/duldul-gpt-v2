# 둘둘 통합 수정본 테스트 보고서

검사 대상: `duldul-gpt-v2` 통합 수정본

| 검사 | 결과 | 확인 내용 |
|---|---|---|
| TypeScript/TSX 구문 | 통과 | 앱, API, 라이브러리, Worker 파일 파싱 |
| 정적 기능 테스트 | 5/5 통과 | Codespaces, AI, 관리자, 추천, 알림, 보안 제외 규칙 |
| PWA | 통과 | 매니페스트 소스, 서비스 워커 구문, 아이콘 크기 |
| 데이터베이스 | 통과 | 구버전 스키마 + 신규 마이그레이션, 핵심 SQLite 쿼리 |
| 비밀정보 검사 | 통과 | 실제 키 형식 문자열 없음 |
| 개인 이름 검사 | 통과 | 특정 가족·사용자 이름 하드코딩 없음 |
| 전체 npm 빌드 | 환경 차단 | 내부 npm 저장소 503 오류로 의존성 설치 중단 |
| 실제 외부 API | Codespaces 확인 필요 | 사용자의 Secrets와 인터넷 연결 필요 |

## 정적 테스트 명령

```bash
npm run test:static
```

현재 결과:

```text
5 tests, 5 passed, 0 failed
```

## Codespaces 최종 실행 검사

```bash
npm install
npm run typecheck
npm run test:static
npm run build
npm run dev
```
