# 위키 PR 마감 검증

## 범위
`feat/wiki` → `main`. 브랜치 기존 위키 백엔드/마이그레이션, 전체 그래프 연동, 이후 공통 헤더·사이드바·위키 UI 변경을 함께 제출한다. 승인된 위키 목록 API 외 서버 변경은 이번 마감에서 하지 않았다.

## 실행 결과
- ESLint, TypeScript: 통과.
- Vitest: 21 files / 176 tests 통과. 실제 로컬 PostgreSQL, 인증/AI mock 경계는 기존 테스트 규칙 유지.
- 전체 Playwright 74개: 첫 실행 62 passed / 11 failed / 1 skipped(실제 AI opt-in).
- 과거 버튼명/로그인 복귀 URL/사이드바 위치/출처 없음 표현/가운데 정렬 기대값을 현재 계약에 맞춰 수정. timeout 확대나 테스트 삭제 없음.
- 해당 7개 재실행: 5 passed / 2 failed. 전체 그래프 stale-data 안내 누락과 위키 스크롤 복귀 불일치 발견.
- 사용자 요청으로 전체 그래프 stale-data 안내 누락을 수정. 동일 테스트 재실행 1 passed. lint·TypeScript 재통과.
- 최종 전체 74개 재실행은 하지 않았다. 아래 실패들이 남으므로 Draft PR.

## 남은 실패 / 병합 전 확인
1. ChatInterface: 로그아웃 실패 시 오류 안내 문구를 찾지 못함. 실제 로그아웃·401 보호 경로 테스트는 수정된 URL 계약으로 통과.
2. DesignSystemPreview: 로그인된 상태의 홈 이동은 채팅으로 가므로 기존 `.gg-system` 단일 선택/색상 기대값과 맞지 않음. 디자인 프리뷰 테스트 범위 정리 필요.
3. SessionGraph: hidden → visible 즉시 갱신 1500ms assertion 실패. 기존 코드 복원 비교에서도 재현되던 알려진 문제이며 이번에 삭제/timeout 확장하지 않음.
4. WikiFlow: busy 삭제 오류가 dialog 내부에 나타나지 않음. Toast를 사용하는 오류 표시와 modal 내부 전달 확인 필요.
5. GlobalWiki: 목록/화면 복귀 시 읽기 위치 600px를 기대하지만 552px 관측. 이전 실행에서는 통과했으므로 재현·원인 분석 필요.

## 검증 한계
- Google OAuth 실로그인과 실제 외부 AI 생성은 검증하지 않음.
- 브라우저 테스트는 실제 DB 사용자/Auth.js 세션 쿠키 사용. AI/작업 완료/오류는 테스트별 route interception 포함.
- 마이그레이션은 브랜치 기존 `add_wiki_models`, `wiki_job_active_index` 포함. 배포 시 migrate deploy 필요.
- `.env*`, `.impeccable/review/`, `test-results/`는 제출하지 않음.

- 최종 production build 통과.
