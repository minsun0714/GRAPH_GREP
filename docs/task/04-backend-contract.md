# ④ 개념 추출·세션 그래프 — 백엔드 계약

> 작성: Claude (백엔드) · 대상: Codex (프론트엔드)  
> 기준: API_SPEC 0.1.0 §3·§9, TRD §10·§11·§15

---

## 1. 담당 경계

| 경로 / 파일                                                                 | 담당                    |
| --------------------------------------------------------------------------- | ----------------------- |
| `app/api/**` (신규: graph, concepts, extractions)                           | Claude                  |
| `lib/graph/**`, `lib/ai/schemas/extraction.ts`, `lib/ai/prompts/extract.ts` | Claude                  |
| `lib/extraction/adapter.ts`                                                 | Claude (기존 파일 채움) |
| `prisma/schema.prisma`, migrations                                          | Claude                  |
| `types/api.ts` (Extraction, Graph 타입 추가)                                | Claude                  |
| `package.json` / `package-lock.json` (`@xyflow/react` 추가)                 | Codex                   |
| `hooks/graph/**`, `components/graph/**`                                     | Codex                   |
| `hooks/useSessionGraph.ts`                                                  | Codex                   |
| `hooks/graph/contracts.ts` (클라이언트 adapter 계약)                        | Codex                   |
| `ChatWorkspace.tsx` 연결                                                    | Codex                   |
| UI/CSS/프론트 테스트                                                        | Codex                   |

**공통 파일 (`types/api.ts`):** Claude가 Extraction, Source, WikiTarget, GraphNode, GraphEdge, Graph, ConceptDetail 타입을 추가한다. Codex는 `import type { ... } from '@/types/api'`로 참조한다. 충돌 없이 추가만 하며, 기존 타입을 변경하지 않는다.

---

## 2. 서버 타입 (`types/api.ts` 추가분)

```ts
export type ExtractionStatus = 'pending' | 'running' | 'done' | 'failed'

export type Extraction = {
  id: string
  sessionId: string
  assistantMessageId: string
  status: ExtractionStatus
  errorCode: string | null
}

export type Source = {
  sessionId: string
  sessionTitle: string
  messageId: string | null
}

export type WikiTarget = {
  conceptId: string
  wikiId: string
  sectionKey: string | null
  reason: 'explicit-section' | 'session-source' | 'first-section' | 'empty-document'
}

export type GraphNode = {
  id: string // Concept ID
  name: string // canonicalName
  description: string
  position: { x: number; y: number } | null
  wikiTarget: WikiTarget | null // 04단계: 항상 null (위키 미구현)
}

export type RelationLabel =
  'extends' | 'uses' | 'implements' | 'is-a' | 'part-of' | 'requires' | 'enables'

export type GraphEdge = {
  id: string
  source: string // Concept ID
  target: string // Concept ID
  label: RelationLabel
  direction: 'directed' | 'undirected'
  sourceType: 'extracted' | 'inferred'
}

export type Graph = {
  revision: string // ISO 타임스탬프 (변경 감지용, 파싱 의미 없음)
  nodes: GraphNode[]
  edges: GraphEdge[]
  extractions: Extraction[] // 세션 그래프: 해당 세션의 추출 상태 / 전체 그래프: []
}

export type ConceptDetail = {
  id: string
  name: string
  description: string
  sources: Source[]
  wikiTarget: WikiTarget | null // 04단계: 항상 null
}
```

---

## 3. API 엔드포인트

### `GET /api/sessions/:id/graph`

응답: `{ data: Graph }`

- `revision`: ISO 타임스탬프 문자열. 내용 변경 시 갱신됨.
- `nodes`: 세션에 연결된 Concept 목록. `position`은 현재 항상 `null` (좌표 저장 API 범위 외).
- `edges`: 세션 내 ConceptRelation. `(source, target, label, direction, sourceType)` 기준 중복 제거.
- `extractions`: 해당 세션의 Extraction 목록 (pending/running/done/failed).
- `wikiTarget`: 항상 `null` (위키 05단계).

오류:

- 401 UNAUTHENTICATED
- 404 NOT_FOUND (세션 없음 또는 타 사용자)

### `GET /api/concepts/:id?sessionId=`

응답: `{ data: ConceptDetail }`

- `sessionId` (optional query): 소유권만 검증. 04단계에서 `wikiTarget` 계산에 미사용.
- `sources`: 이 개념이 등장한 세션 목록 (SessionConcept 기준).

오류:

- 401 UNAUTHENTICATED
- 404 NOT_FOUND

### `PATCH /api/concepts/:id`

요청: `{ name?: string; description?: string }` (최소 1개 필수)

응답: `{ data: ConceptDetail }`

- 동일 canonicalName(대소문자 무시) 충돌 → 409 CONCEPT_NAME_CONFLICT

오류:

- 400 VALIDATION_ERROR
- 401 UNAUTHENTICATED
- 404 NOT_FOUND
- 409 CONCEPT_NAME_CONFLICT

### `DELETE /api/concepts/:id`

응답: 204 No Content

**전역 삭제 정책 (04단계 적용 기준):**

- Concept 삭제 시 연결된 모든 ConceptRelation(source 또는 target), SessionConcept, ConceptAlias 함께 삭제.
- Wiki는 04단계에서 미구현이므로 cascade 없음. 05단계 위키 구현 시 연결 Wiki/WikiSection도 삭제 예정.
- **UI에서 전역 영향 확인 다이얼로그 필요.** 삭제 전 "이 개념이 N개 세션과 M개 관계에서 사용됩니다. 삭제하면 모든 연결이 제거됩니다." 형태.

오류:

- 401 UNAUTHENTICATED
- 404 NOT_FOUND

### `POST /api/extractions/:id/retry`

요청: `{}` + `Idempotency-Key` 헤더 (필수)

응답: 202 `{ data: Extraction }`

- `failed` 상태인 Extraction만 허용. 다른 상태는 409 INVALID_EXTRACTION_STATE.
- 추출을 `pending`으로 리셋 후 비동기 재실행.

오류:

- 400 VALIDATION_ERROR (Idempotency-Key 누락)
- 401 UNAUTHENTICATED
- 404 NOT_FOUND
- 409 INVALID_EXTRACTION_STATE (failed가 아님)

---

## 4. Extraction 상태 머신

```
              registerExtraction()
                     │
              [chat completed]
                     ▼
               ┌─────────┐
               │ pending │◄─── retry API (failed → pending)
               └────┬────┘
                    │ runExtraction() 원자적 획득
                    ▼
               ┌─────────┐
               │ running │
               └────┬────┘
           ┌────────┴────────┐
           ▼                 ▼
      ┌─────────┐       ┌────────┐
      │  done   │       │ failed │
      └─────────┘       └────────┘
                            │
                    errorCode 목록 참고
```

**errorCode 값:**

| 코드                   | 의미                      |
| ---------------------- | ------------------------- |
| `AI_EXTRACTION_FAILED` | AI generateObject 오류    |
| `SESSION_DELETED`      | 추출 중 세션이 삭제됨     |
| `INVALID_RESPONSE`     | AI 응답 스키마 불일치     |
| `DB_ERROR`             | 그래프 저장 트랜잭션 실패 |

**내구성 보장 수준:** Extraction 레코드는 DB에 영속됩니다. `pending` 레코드는 chat 완료 직후 생성되어 추출 필요 상태를 추적합니다.

**스테일 lease 자동 복구 (`pending`/`running` 영구 잔류 방지):**
`GET /api/sessions/:id/graph` 응답 직전에 stale 추출을 `failed`로 전환합니다:

- `pending` → `failed(STALE)`: 15분 초과 시 (실행 시작 실패)
- `running` → `failed(STALE)`: 5분 초과 시 (실행 중 프로세스 종료)

이후 `failed` 상태이므로 retry API로 복구 가능합니다. retry API도 동일 복구를 실행합니다.
자동 재시도 큐는 MVP 범위 외입니다.

**개념 삭제 중 늦은 추출 부활 방지:**
추출 실행 중 사용자가 Concept를 삭제하면:

1. ConceptRelation FK 오류 → 해당 관계만 skip, 추출 계속 진행
2. `runExtraction`은 각 관계 저장을 개별 try-catch로 처리
3. 삭제된 개념과의 관계가 없더라도 추출을 `done` 처리 (부분 성공)
   단, 삭제된 개념 자체를 복원하지 않습니다. 대화에서 같은 canonicalName이 다시 추출되면 새 Concept가 생성됩니다.

---

## 5. 폴링 계약 (API_SPEC §9 준수)

| 조건                                               | 동작                                      |
| -------------------------------------------------- | ----------------------------------------- |
| `extractions`에 `pending` 또는 `running` 항목 있음 | 2초 간격 polling                          |
| 화면 비활성 (`visibilitychange: hidden`)           | polling 중지                              |
| 화면 재진입 (`visible`)                            | 즉시 1회 조회                             |
| 채팅 `completed` 이벤트 수신                       | 즉시 1회 조회 (extractionId 비교 가능)    |
| 모든 `done` 또는 `failed`, 또는 `extractions: []`  | polling 중지                              |
| `failed` Extraction 존재                           | retry 버튼 표시 (새 UUID Idempotency-Key) |
| `revision` 변경                                    | 그래프 상태 갱신 (전체 snapshot 교체)     |

polling 중 오류: 현재 그래프를 유지하고 재시도. 추출 실패가 기존 그래프를 지우지 않음.

---

## 6. SSE `completed` 이벤트 변경

기존 `SseCompleted.extractionId`가 `null`이던 것이 실제 Extraction ID 문자열로 반환됩니다.

```ts
// types/api.ts 기존 타입 (변경 없음, 의미만 변경)
export type SseCompleted = {
  generationId: string
  assistantMessageId: string
  extractionId: string | null // 이제 실제 ID 반환 (추출 등록 성공 시)
}
```

extractionId가 있으면 `GET /api/sessions/:id/graph`를 즉시 조회해 초기 pending 상태를 확인합니다.

---

## 7. 세션 삭제 시 동작

- 세션 삭제 → Extraction 레코드 cascade 삭제 (DB onDelete: Cascade).
- ConceptRelation.sessionId → SET NULL (관계 보존, 출처 불명).
- Concept, ConceptAlias, SessionConcept: 세션 삭제 시 SessionConcept cascade 삭제. Concept 자체는 보존.
- **추출 경합:** 실행 중인 추출이 세션 삭제 후 완료되려 할 때, 그래프 데이터 저장 직전에 세션 존재 여부를 재확인합니다. 세션이 없으면 errorCode `SESSION_DELETED`로 중단하고 데이터를 복원하지 않습니다.

---

## 8. API_SPEC 대비 변경·명확화 사항

| 항목                           | 원문                             | 적용 기준                                                |
| ------------------------------ | -------------------------------- | -------------------------------------------------------- |
| 개념 삭제 cascade              | "제안 정책"                      | 04단계에서 적용. Wiki cascade는 05단계 추가.             |
| `wikiTarget`                   | 위키 연결 선택 로직              | 위키 없으면 `null` 반환 (05단계 전까지)                  |
| Extraction 내구성              | "fire-and-forget" vs 명시적 복구 | Extraction 레코드 영속 + 수동 retry API                  |
| `GET /api/graph` (전체 그래프) | §9 명시                          | 06단계 범위. 현재 미구현                                 |
| `@@unique` sessionId null 동작 | Postgres NULL distinct           | 세션 삭제 후 동일 관계 중복 허용 (display에서 중복 제거) |
| `position` 반환                | SessionConcept.x/y               | 현재 항상 null (좌표 저장 API 범위 외)                   |

---

## 9. mock adapter 사용 시

백엔드 미완성 상태에서 Codex가 mock adapter로 작업할 때의 계약:

**Graph mock 형식:**

```ts
const mockGraph: Graph = {
  revision: new Date().toISOString(),
  nodes: [
    { id: 'c1', name: 'React', description: 'UI 라이브러리', position: null, wikiTarget: null },
    { id: 'c2', name: 'Node.js', description: 'JS 런타임', position: null, wikiTarget: null },
  ],
  edges: [
    {
      id: 'e1',
      source: 'c1',
      target: 'c2',
      label: 'uses',
      direction: 'directed',
      sourceType: 'extracted',
    },
  ],
  extractions: [
    { id: 'ext1', sessionId: 's1', assistantMessageId: 'm2', status: 'done', errorCode: null },
  ],
}
```

실제 API 준비 후 adapter 교체만으로 연결 가능하도록 hook 인터페이스를 `GET /api/sessions/:id/graph` → `{ data: Graph }` 형태로 맞춰주세요.
