# 커밋 전 검토 — 2026-12-07

사용자가 현재 변경의 커밋 및 minsun0714/generation-quality 브랜치 push를 승인했다. 기존 문서의 “commit/push 미실시”는 before 측정 완료 시점의 기록이다. main 병합, 생성 품질 after 및 추가 개선은 이번에도 범위 밖이다.

## 확인

- 원본 frozen/과거 증거 13개와 측정 코드 파일 SHA-256이 보존 기록과 일치한다. 원본 결과·smoke·제외된 실행·리뷰와 v2 결과를 모두 포함한다.
- 저장 변경은 허용된 assistant 메시지 출처 ID 필터링·중복 제거에 한정된다. 생성/추출 프롬프트 불변.
- v2는 문맥별 이름 대응만 확장한다. Hash Table/Hash Function, 관계 방향·레이블을 동치 처리하지 않으며 복수 후보·Embedding Vector 모호성을 기록한다.
- 이번 재검사: 평가기/위키 단위 테스트 16 통과, DB 통합 6 skipped(DATABASE_URL 미설정). 앞선 실제 로컬 DB 13/13 통과 증거는 evidence/wiki-regression.log에 보존했다. 이번에는 유료 평가와 DB 통합을 재실행하지 않았다.
- 대상 ESLint, TypeScript noEmit 통과. 원본 출력 재포맷/수정 없음.
- .env* 및 test-results/는 커밋 대상에서 제외한다. 테스트/평가 로그는 문서에 연결된 증거만 포함한다.

## 미해결 사항 — 수정하지 않음

1. live basic-idempotency의 추가 위키 저장 INTERNAL_ERROR. 원시 출력 U+0000이 원인 후보이나 확정하지 않았다. 원본 결과와 baseline.md에 실패로 남긴다.
2. 회귀 테스트 setup()이 각 사례마다 otherUser도 생성하지만 6개 중 5개 사례의 finally는 testUser만 삭제한다. 따라서 이전 “평가 사용자 37개 잔존 0”은 pipeline 평가 대상 ID에만 해당하며 위키 회귀 테스트의 보조 사용자 cleanup까지 보장하지 않는다. 테스트 정리 헬퍼는 삭제 오류도 삼킨다. 추가 개선 금지에 따라 이번에는 코드/DB를 변경하지 않았으며 후속 정리·테스트 보완이 필요하다.
3. v2 집계는 productDiffHash/commit 관련 증거를 사용한다. 커밋 후 동일 소스라도 HEAD 기준 dirty diff가 달라지므로 향후 after 비교 시 보존된 worker/소스 해시와 커밋 전 제품 diff를 함께 확인해야 한다. 기존 원본 manifest를 사후 수정하지 않는다.

## 스테이징 검사

비밀 환경값 및 일반 API 키/개인키 패턴을 스테이징 내용과 대조했으며 일치 없음. .env*와 test-results/가 스테이징에 없는 것을 확인했다.
전체 git diff --cached --check에는 원본 증거 로그의 마지막 빈 줄과 보존된 patch의 공백 문맥 줄 경고가 있다. 증거 해시를 보존하기 위해 재포맷하지 않는다. 해당 증거 디렉터리를 제외한 코드·문서 whitespace 검사는 통과했다.
