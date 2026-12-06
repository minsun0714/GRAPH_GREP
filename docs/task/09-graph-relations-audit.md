# §09 Graph Relations Audit

범위: 관계 데이터 계약 검증 (방향·중복·소유권·필터)
상태: **완료** — 확정 버그 없음, 테스트 추가, 차기 요구사항 기록

---

## 1. 감사 범위

| 파일                                                  | 역할                                       |
| ----------------------------------------------------- | ------------------------------------------ |
| `lib/graph/normalize.ts`                              | `normalizeRelationIds` — undirected 정규화 |
| `lib/graph/globalGraph.ts`                            | 전체 그래프 쿼리·중복 제거·유도 부분그래프 |
| `lib/graph/extract.ts`                                | 관계 저장 (write-time 정규화)              |
| `app/api/sessions/[id]/graph/route.ts`                | 세션 그래프 API                            |
| `app/api/graph/route.ts`                              | 전체 그래프 API                            |
| `app/api/sessions/[id]/graph/selection/route.ts`      | 개념 선택·관계 savedAt 갱신                |
| `prisma/schema.prisma` → `ConceptRelation`            | DB 스키마·unique 제약                      |
| `hooks/graph/contracts.ts`, `types/api.ts`            | `GraphEdge` DTO                            |
| `app/api/graph/route.test.ts`                         | 전체 그래프 통합 테스트 (기존 10 케이스)   |
| `app/api/sessions/[id]/graph/route.test.ts`           | 세션 그래프 통합 테스트 (기존)             |
| `app/api/sessions/[id]/graph/selection/route.test.ts` | 선택 API 통합 테스트 (기존)                |
| `lib/graph/normalize.test.ts`                         | **신규** — normalize 단위 테스트           |

---

## 2. 점검 항목별 결과

### 2.1 Directed 관계 방향 보존

**결론: 정상 ✅**

- `normalizeRelationIds`는 `direction === 'undirected' && sourceId > targetId`일 때만 교환.
  `directed` 행의 `sourceConceptId`/`targetConceptId`는 쓰기·읽기 모두 그대로 유지된다.
- `extract.ts`: `normalizeRelationIds` 호출 후 upsert → DB에는 항상 정규화된 값이 저장.
- `globalGraph.ts` 읽기 시 directed 행에 대해 추가 교환 없음.
- 세션 그래프 route: DB raw 값 그대로 사용 — write-time 정규화에 의존(올바름).
- 기존 테스트: `result.edges.find((edge) => edge.source === ids[1])?.target === ids[0]` (directed 역방향 보존 검증).

### 2.2 Undirected 중복 제거

**결론: 정상 ✅**

- 저장 시(`extract.ts`): `normalizeRelationIds` 적용 → 소문자 사전순으로 source ≤ target.
- DB unique 제약 `(userId, sourceConceptId, targetConceptId, label, direction, sessionId)` — 같은 세션·레이블의 undirected 행은 항상 하나.
- 전체 그래프 읽기 시 인라인 재정규화 (`globalGraph.ts:74-75`) — 쓰기 전부터 존재하는 비정규화 과거 행(historical rows)에 대한 방어적 처리로, 현행 write pipeline과 일관성을 해치지 않는다.
- 기존 테스트: `normalizes undirected endpoints even for noncanonical historical rows` — 역방향 행 2개 → 엣지 1개.

### 2.3 세션 간 동일 관계 전체 그래프 병합

**결론: 정상 ✅**

전체 그래프 중복 제거 키: `[source, target, label, direction, sourceType]`.
`sessionId`는 키에 포함되지 않아 복수 세션의 동일 관계가 하나의 엣지로 합쳐진다.

- 엣지 ID: `global-${sha256(key)}` — 세션 삭제 후에도 동일한 ID 유지(content-addressable).
  기존 테스트: 세션 삭제 후 동일 엣지 ID 반환 검증.
- `sourceType`이 키에 포함 → 같은 (node, label, direction)이라도 `extracted`/`inferred`가 다르면 별개 엣지. 이는 의도적 설계이며 테스트로 검증됨 (`expect(result.edges).toHaveLength(4)`).

### 2.4 사용자 소유권·격리

**결론: 정상 ✅**

| 쿼리 경로             | userId 조건                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 전체 그래프 개념      | `where: { userId, savedAt: { not: null } }`                                                                                                       |
| 전체 그래프 관계      | `where: { userId, savedAt: { not: null }, sourceConcept: { userId, savedAt: { not: null } }, targetConcept: { userId, savedAt: { not: null } } }` |
| 세션 그래프 세션 확인 | `findFirst({ where: { id: sessionId, userId } })`                                                                                                 |
| 세션 그래프 관계      | `where: { userId, sessionId, sourceConceptId: { in: conceptIds }, targetConceptId: { in: conceptIds } }`                                          |

타 유저 개념을 가리키는 cross-owner 관계 행이 있어도 양 쪽 개념 모두 `userId` 조건으로 필터링되어 노출되지 않는다.
기존 테스트: `does not leak malformed cross-owner relations`.

### 2.5 검색·태그 필터 유도 부분그래프

**결론: 정상 ✅**

- 검색(`q`): `concept.canonicalName` + alias 포함 여부로 개념 집합 계산 → 그 집합에 양 끝점이 모두 속하는 관계만 포함 (`!ids.has(source) || !ids.has(target)` → continue).
- 태그(`tag`): `topicWhere(tag)` → `where: { tags: { some: { tagId: tag } } }`로 개념 필터, 소유권은 개념 쿼리의 `userId` 조건에서 보장.
- 두 경우 모두 표준 유도 부분그래프(both-endpoints-in-set) 방식으로 엣지를 필터한다.
- 기존 테스트: `matches names and aliases case-insensitively, returns induced edges only`.

---

## 3. 추가된 테스트

### `lib/graph/normalize.test.ts` (신규, 4 케이스)

| 케이스                   | 검증 내용                                            |
| ------------------------ | ---------------------------------------------------- |
| `directed` 방향 보존     | A→B, B→A 모두 source/target 변경 없음                |
| `undirected` 사전순 정렬 | source > target → 교환; source < target → 유지       |
| 멱등성                   | 이미 정규화된 undirected 쌍을 재정규화해도 동일 결과 |
| CUID 형태 ID            | 실제 사용 ID 형식에서도 사전순 비교 일관성 확인      |

---

## 4. 확정 버그

**없음.**

---

## 5. 차기 단계 요구사항 (이번 범위 외)

관계 상세/출처 UI 구현 시 아래 필드가 현재 DTO에 없어 신규 API 또는 DTO 확장이 필요하다.

현재 `GraphEdge` (`types/api.ts`):

```ts
{
  saved?: boolean
  id: string          // 전체 그래프: sha256 해시, 세션 그래프: DB row id
  source: string      // conceptId
  target: string      // conceptId
  label: RelationLabel
  direction: 'directed' | 'undirected'
  sourceType: 'extracted' | 'inferred'
}
```

**누락 필드:**

- `sessionIds: string[]` — 이 관계가 등장한 세션 목록
- `sessionTitles: string[]` — 세션 제목 (표시용)
- `messageId: string | null` — 출처 메시지
- `createdAt: string` — 최초 등록 시각

**전달 방식 옵션:**

1. `GET /api/graph/edges/[id]` (새 엔드포인트) — 전체 그래프 해시 ID로 DB에서 집계
2. `GraphEdge`에 `sources: { sessionId, sessionTitle, messageId }[]` 필드 추가 — 전체 그래프 쿼리 시 `groupBy` 또는 `relations.findMany` 집계 필요

API/DTO 확장은 다음 작업 범위에서 설계한다. 출처 필드는 기존 DB에 있으므로 이를 노출하는 데 DB 스키마 변경이 반드시 필요한 것은 아니다. 전체 그래프 해시 ID는 DB 행 ID가 아니므로 직접 조회할 수 없고, 사용자 소유 관계의 동일 집계 키로 해시를 재계산하거나 별도 조회 계약을 정해야 한다.
