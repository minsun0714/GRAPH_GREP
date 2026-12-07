# 이번 변경 범위와 증거

## 평가기 v2 (생성 품질 개선과 별개)

[변경 근거/실행 계약](../../evals/quality/v2/README.md). frozen 1.0.0 데이터·rubric·lock은 그대로 유지하고 v2 실행기/매칭/결과 경로를 분리했다.
Database Index/Database Transaction 문맥별 동일 개념 표기를 허용한다. 복수 대상 및 Embedding Vector의 의미 모호성은 기록하고 통과시키지 않는다. Hash Table/Hash Function, Isolation/Isolation Level, 관계 방향·레이블은 동치로 만들지 않았다.
검사: 매칭/방향/모호성 및 기존 스키마·예산 단위 테스트 9개 통과. TypeScript noEmit 및 대상 ESLint 통과. Next.js 설치본 Vitest 가이드 확인; 신규 Next API 사용 없음.
원본 환경은 EVAL_ENV_DIR로 프로세스 내 로드한다. 키 존재/로컬 DB 여부만 확인하며 값을 출력·복사하지 않는다. 기존 getModel, 기존 모델 및 제한을 유지한다.

## 위키 저장 버그 수정 — Claude 담당, Codex 검증 완료

[Claude 완료 보고](evidence/wiki-fix-ready.md), [정확한 제품 diff](evidence/wiki-storage-fix.diff), [파일/실행 코드 SHA-256](evidence/before-code-hashes.json), [실제 DB 회귀 결과](evidence/wiki-regression.log).

- 현재 세션의 허용된 assistant 메시지 ID만 출처 저장에 사용하고 중복 제거. stableKey/비존재/타 사용자 ID를 쓰기 전에 걸러 Postgres 트랜잭션 abort 방지. 기존 쓰기 오류를 삼키던 catch 제거.
- Claude 자체 실행은 단위 7 통과/DB 6 skipped였다. Codex가 기존 원본 workspace 로컬 환경을 값 출력 없이 로드하고 실제 DB로 다시 실행하여 **13/13 통과, skip 0**, AI는 mock(유료 호출 0)임을 확인했다.
- v2 faults는 실제 DB worker 재시도/중복 전달 **3/3**, 유료 호출 0, 전체 cleanup=true.
- 제품 변경 파일은 lib/wiki/generate.ts뿐(신규 회귀 파일 lib/wiki/generate.test.ts 별도). 프롬프트 3개 hash는 초기 원본과 동일. provider/추출 코드 수정 없음.
- 수정 diff SHA-256: 80f2754109b229930d49e48954f0972ff38093808777ef024e3157291bbf2ecb.
- 저장 필터링은 사실 정확성·출처 지지 개선이 아니다. 모델이 잘못된 sourceMessageIds를 내면 v2 rawInvalidCitations는 계속 실패로 기록한다. 메시지 삭제 경쟁 조건은 이 수정의 검증 범위 밖이다.

재현: @next/env의 loadEnvConfig('/Users/minsun/orca/GRAPH_GREP', true)로 현재 프로세스 환경을 로드하고 로컬 DB hostname을 검증한 뒤 spawnSync('npx', ['vitest','run','lib/wiki/generate.test.ts'], { env: process.env })를 실행했다. 환경 파일 복사/비밀값 출력 없음.

## 생성 품질 after — 미수행

개념·관계 추출, 위키 사실·출처 프롬프트 변경 및 그 after 측정은 **수행하지 않았다**. 비교용 before는 저장 안전성 수정 후의 출발점이지 생성 품질 개선 후 결과가 아니다.
다음 사용자 지시 전에는 생성 품질 개선/after를 진행하지 않는다. 구조 pass는 의미 정확도나 출처 지지율이 아니다.


## 비교용 before 및 최종 확인

[기준선 상세](baseline.md): v2 fixed 9/17, live 6/17, faults 3/3. fixed/live 각 전체 1회, 99호출, $0.14975935 추정. 기존 관측값은 그대로 보존했다.
fixed cumulative-closure-scope에서 잘못된 출처 ID 5개가 있어도 위키 생성·보완 완료, citationIntegrity는 실패: 저장 안전성과 모델 품질을 분리한 실제 관측이다.
live basic-idempotency에서 별도 INTERNAL_ERROR가 남았다(원시 텍스트 U+0000 관찰, 원인 확정 아님). 추가 제품 수정이나 유료 재측정은 하지 않았다.

최종 검사: 평가기 테스트 9/9, 실제 DB 위키 회귀 13/13, faults 3/3, 대상 ESLint/TypeScript noEmit/git diff --check 통과. Vite configLoader 및 AI SDK generateObject deprecation 경고는 존재하며 이번 범위에서 SDK 변경하지 않았다.
기록된 평가 사용자 37개 실제 DB 잔존 0. 원본 13개 불변 및 실행 코드/프롬프트 해시 불변 재확인. 기존 미커밋 파일 보존. commit/push 미실시.
