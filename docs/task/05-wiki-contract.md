# 05 위키 프론트↔백엔드 계약

> 담당: Claude(백엔드) / Codex(프론트)  
> 기준: API_SPEC 0.1.0 §3·10·11

---

## 1. API 경로 (백엔드 담당)

| Method | 경로                               | 응답                                                            |
| ------ | ---------------------------------- | --------------------------------------------------------------- |
| GET    | `/api/wiki`                        | `{ data: WikiSummary[], page: { nextCursor: string \| null } }` |
| GET    | `/api/wiki/:conceptId`             | `{ data: Wiki }`                                                |
| DELETE | `/api/wiki/:conceptId`             | `204 No Content`                                                |
| POST   | `/api/wiki/:conceptId/generations` | `202 { data: WikiJob }`                                         |
| GET    | `/api/wiki-jobs/:id`               | `{ data: WikiJob }`                                             |

---

## 2. DTO (`types/api.ts` — Claude 추가)

```ts
// 위키 목록 카드
type WikiSummary = {
  id: string
  conceptId: string
  title: string // concept.canonicalName
  updatedAt: string
}

// WikiSection 출처 (API_SPEC §3 Source와 동일 형태)
type WikiSectionDto = {
  id: string
  stableKey: string
  heading: string
  content: string // Markdown. raw HTML·위험 URL 렌더러에서 차단
  order: number
  sources: Source[] // 이 섹션이 도출된 세션·메시지
}

// 위키 전체
type Wiki = WikiSummary & {
  revision: string
  sections: WikiSectionDto[]
  sources: Source[] // 기여 세션 목록
  target: WikiTarget
  sourceState: 'available' | 'none'
}

// 작업
type WikiJob = {
  id: string
  conceptId: string
  sessionId: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  result: 'created' | 'updated' | 'unchanged' | null
  wikiId: string | null
  errorCode: string | null
}

// 그래프 노드 위키 연결 (기존 타입 — 여기서는 참조만)
// WikiTarget.reason:
//   'explicit-section'  — sectionKey 명시, 해당 섹션 존재
//   'session-source'    — sessionId 기준 최신 출처 섹션
//   'first-section'     — fallback: 첫 섹션
//   'empty-document'    — 위키에 섹션 없음
```

---

## 3. 오류 계약

| HTTP | code                       | 설명                                |
| ---- | -------------------------- | ----------------------------------- |
| 400  | VALIDATION_ERROR           | Zod 검증 실패, 필수 필드 누락       |
| 400  | MISSING_IDEMPOTENCY_KEY    | Idempotency-Key 헤더 누락           |
| 401  | UNAUTHENTICATED            | 미인증                              |
| 404  | NOT_FOUND / WIKI_NOT_FOUND | 없는 리소스 (소유하지 않은 것 포함) |
| 409  | GENERATION_IN_PROGRESS     | 개념에 활성 작업 존재               |
| 409  | IDEMPOTENCY_CONFLICT       | 같은 키·다른 body                   |
| 422  | NO_SOURCE_MESSAGES         | 세션에 완료된 대화 없음             |
| 500  | INTERNAL_ERROR             | 서버 오류                           |

응답 형식:

```json
{ "error": "메시지", "code": "CODE", "requestId": "req_xxx" }
```

DELETE 성공은 본문 없이 204.

---

## 4. 주요 동작

### GET /api/wiki (목록)

- query: `cursor?`, `limit?`(기본 20, 최대 100), `q?`(최대 100자)
- 정렬: `updatedAt DESC, id DESC`
- q 검색: `concept.canonicalName ILIKE '%q%'`

### GET /api/wiki/:conceptId

- query: `sessionId?`, `sectionKey?`
- target 선택 순서 (spec §10):
  1. `sectionKey` 명시 + 해당 섹션 존재 → `reason: explicit-section`
  2. `sessionId` 기준 WikiSectionSource 중 message.createdAt DESC → `reason: session-source`
  3. 동률: `section.order ASC, stableKey ASC`
  4. 연결 없거나 sessionId 생략 → 첫 섹션 (`order ASC`) → `reason: first-section`
  5. 섹션 없음 → `sectionKey: null, reason: empty-document`
  6. 존재하지 않는 sectionKey → fallback(위 순서대로), 404 아님
- `sessionId` 명시 시 소유권 검증 (다른 사용자 세션 → 404)

### POST /api/wiki/:conceptId/generations

- 헤더: `Idempotency-Key` 필수 (누락 → 400)
- body: `{ sessionId: string }`
- sessionId와 conceptId 모두 본인 소유, 세션에 완료 메시지 존재해야 함
- 개념에 활성 job(pending/running) 존재 시 → 409 GENERATION_IN_PROGRESS  
  `{ "error": "...", "code": "GENERATION_IN_PROGRESS", "details": { "jobId": "..." } }`  
  → Codex는 `details.jobId`로 기존 작업 polling 연결
- 같은 Idempotency-Key → 같은 job 반환
- 202로 WikiJob 반환. 작업은 `waitUntil` 후 실행 (§6 참고)

### GET /api/wiki-jobs/:id

- 작업 상태 polling. 2초 간격 권장
- 완료(status=completed) 후 wiki + graph 재조회

### DELETE /api/wiki/:conceptId

- 개념·관계 보존, Wiki·WikiSection·WikiSource만 삭제
- 활성 job 존재 시 → 409 RESOURCE_BUSY

---

## 5. wikiTarget 연결 (기존 API 보완)

### GET /api/sessions/:id/graph

```ts
// GraphNode.wikiTarget 이제 실제 값 채움
// sessionId = 현재 세션
{
  wikiTarget: {
    conceptId: string
    wikiId: string
    sectionKey: string | null
    reason: 'explicit-section' | 'session-source' | 'first-section' | 'empty-document'
  } | null  // 위키 없으면 null
}
```

### GET /api/concepts/:id

```ts
// ?sessionId=... 제공 시 해당 세션 기준 target
{
  wikiTarget: WikiTarget | null
}
```

---

## 6. 작업 실행 방식

```
POST /api/wiki/:conceptId/generations
  → DB에 WikiJob(status=pending) 영속 저장  ← 202 반환
  → @vercel/functions waitUntil(runWikiJob(jobId))
       └ 응답 후에도 Vercel 함수 수명 유지해 완료까지 실행
         ├ pending → running (원자적 전환)
         ├ 세션·개념·계정 삭제 감지 → failed(RESOURCE_DELETED)
         ├ AI 생성/보완 → DB 트랜잭션 저장
         └ completed / failed
```

**실행 보장 범위**: `waitUntil`은 Vercel 함수의 최대 실행 시간(Hobby 10s, Pro 60s, Enterprise 15min)
내에서 완료를 보장한다. 함수 타임아웃 시 job=running으로 잔존한다.

**stale 복구**: `pending > 15분, running > 5분` → `failed(STALE)` 자동 전환.
GET /api/wiki-jobs/:id 호출 시 stale 복구 선행. 클라이언트는 failed 상태를 보고 새
Idempotency-Key로 재요청한다.

**로컬 개발**: `@vercel/functions`의 `waitUntil`은 Node.js 환경에서 promise를 실행한다.
완료 전 프로세스 종료 시 job=pending 잔존. stale 복구 후 재요청으로 복구한다.

---

## 7. 담당 경계

| 항목                            | Claude                                                   | Codex |
| ------------------------------- | -------------------------------------------------------- | ----- |
| prisma/schema.prisma            | ✅ Wiki/WikiSection/WikiSectionSource/WikiSource/WikiJob | ❌    |
| types/api.ts Wiki DTO           | ✅                                                       | ❌    |
| lib/wiki/\*                     | ✅                                                       | ❌    |
| lib/ai/prompts/wiki.ts          | ✅                                                       | ❌    |
| lib/ai/schemas/wiki.ts          | ✅                                                       | ❌    |
| app/api/wiki/\*\*/route.ts      | ✅                                                       | ❌    |
| app/api/wiki-jobs/\*\*/route.ts | ✅                                                       | ❌    |
| hooks/wiki/\*, useWiki\*.ts     | ❌                                                       | ✅    |
| components/wiki/\*              | ❌                                                       | ✅    |
| ChatWorkspace 연결              | ❌                                                       | ✅    |
| Playwright E2E                  | ❌                                                       | ✅    |

공통 `types/api.ts` 위키 DTO는 Claude가 추가. Codex는 그 타입을 import만.

---

## 8. 환경 변수 (신규 없음)

기존 `AI_PROVIDER`, `AI_EXTRACT_MODEL`(없으면 `AI_MODEL`)을 위키 생성에도 사용.  
별도 wiki model env var는 MVP에서 추가하지 않음.
