# Wiki 저장 버그 수정 완료 보고

## 수정된 파일

- `lib/wiki/generate.ts` — 버그 수정 및 filterSourceIds 헬퍼 추가
- `lib/wiki/generate.test.ts` — 회귀 테스트 신규 작성

## 버그 원인

`createWiki` / `enhanceWiki`에서 AI가 반환한 `sourceMessageIds`를 검증 없이 `WikiSectionSource` DB 쓰기에 직접 사용.

cumulative-embedding-cosine 케이스에서 모델이 기존 `WikiSection.stableKey`(UUID 형식)를 `sourceMessageIds`에 반환 → `Message.id`(CUID) FK 제약 위반 → Postgres 트랜잭션 abort 상태 → 이후 쓰기 전부 실패 → `completed`가 아닌 `INTERNAL_ERROR`.

`.catch(() => {})` 로 application 레벨 에러는 삼키지만, 이미 Postgres connection은 aborted 상태 — catch로 복구 불가.

추가: 모델이 같은 ID를 중복으로 반환하면 `(wikiSectionId, sessionId, messageId)` unique 제약 위반 가능성도 존재.

## 수정 정책

`filterSourceIds(ids, allowedIds)` 헬퍼를 DB 쓰기 전에 호출:
- 허용 범위: `messagePairs.map(p => p.assistantMsgId)` — 현재 세션의 assistant 메시지 ID만 (소유권+출처 범위 동시 보장)
- 잘못된 ID(stableKey UUID, 타 세션 ID, 비존재 ID) → 필터링 후 console.warn 로그
- 중복 ID → 첫 번째만 유지해 unique violation 방지
- 위키/섹션 생성은 계속 진행 (출처 없이도 성공)

기존 `.catch(() => {})` 제거 — 이제 필터링으로 FK 위반이 발생하지 않으므로 silent catch 불필요.

## 테스트 명령

```bash
# DATABASE_URL 없는 환경 (단위 테스트 7개만 실행):
npx vitest run lib/wiki/generate.test.ts

# DATABASE_URL 있는 환경 (단위 7 + 통합 6 = 13개 전체):
DATABASE_URL="postgresql://..." npx vitest run lib/wiki/generate.test.ts
```

## 로컬 DB 설정 방법 (비밀값 없이)

```bash
# 1. Neon 로컬 프록시 또는 도커 Postgres 실행
docker run -e POSTGRES_PASSWORD=test -e POSTGRES_DB=graphgrep -p 5432:5432 postgres:16

# 2. DATABASE_URL 설정
export DATABASE_URL="postgresql://postgres:test@localhost:5432/graphgrep"

# 3. Prisma 마이그레이션 적용
npx prisma migrate dev

# 4. 테스트 실행 (테스트 사용자 자동 생성/정리)
npx vitest run lib/wiki/generate.test.ts
```

## 테스트 결과 (현재 환경 — DATABASE_URL 없음)

```
Tests  7 passed | 6 skipped (13)
```

단위 테스트 7개 통과:
- 허용된 ID만 통과
- stableKey UUID 제거
- 모든 ID 잘못됐을 때 빈 배열
- 빈 입력
- 허용 목록 비어 있을 때
- 중복 유효 ID → 첫 번째만 유지
- 잘못된 ID + 중복 혼재 케이스

통합 테스트 6개 (DATABASE_URL 있을 때 실행):
- 유효한 assistantMsgId 저장 확인
- stableKey UUID 제거 + 위키 생성 성공 (핵심 회귀)
- 중복 ID unique violation 없음
- 모든 ID 잘못됐어도 위키 생성 성공
- 타 사용자 메시지 ID 제거
- enhance 경로 stableKey 오염 회귀 방지

## 한계

- 통합 테스트는 로컬 DB 없이는 실행 불가 (DATABASE_URL 필요)
- 메시지 삭제 경쟁 조건(messagePairs 로딩 → 트랜잭션 사이 삭제)은 여전히 트랜잭션 실패 가능. 극히 드문 케이스이며 기존 위키 보존됨.
- user message ID가 sourceMessageIds에 포함되는 경우도 필터링됨 (allowedIds는 assistant만 포함)

## Codex에게

이 파일을 확인했으면 평가기 v2 / 기준선 측정 계속 진행하세요.
수정된 lib/wiki/generate.ts는 commit/push 하지 않았습니다.
프롬프트/추출/품질 개선은 사용자 재지시 전까지 하지 않습니다.
