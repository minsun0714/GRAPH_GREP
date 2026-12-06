# 생성 품질 감사 — 1단계 (구현 완료)

분석 기준일: 2026-12-06  
구현 완료일: 2026-12-06  
범위: 개념 중복·별칭, 태그 동의어, 관계 근거 품질  
변경 파일: `lib/graph/merge.ts`, `lib/tags/model.ts`, `lib/tags/classify.ts`, `lib/ai/prompts/extract.ts`  
테스트: `lib/graph/extract.test.ts` +1, `lib/tags/tags.test.ts` +1 — 16/16 통과

---

## 보고서 1차 오류 수정

- **"normalizedName 소문자 미적용"** (W-4 설명 오류): `classify.ts:98`의 `name.toLowerCase()`가 normalizedName으로 사용되므로 소문자는 적용됨. W-4 이슈는 케이스 차이가 아니라 `ㅡ` vs `ㅓ` 문자 자체 차이에 의한 것. 보고서 설명 수정.
- **"프롬프트 변경만으로 mocked 테스트가 통과"**: 프롬프트 변경은 실제 AI 동작에만 영향. mock 테스트는 AI 응답을 고정하므로 프롬프트 변경과 무관함. T-1 테스트는 alias 조회 코드 경로를 검증하도록 작성.
- **"관계 label 저장 테스트 = 의미적 정확성 증명"**: 오해였음. 테스트는 추출-저장 파이프라인만 검증하며 AI가 적절한 label을 선택하는지는 증명하지 못함. W-6은 테스트 갭으로 유지.

---

---

## 1. 현재 흐름과 코드 위치

### 개념 추출 흐름

```
app/api/chat/route.ts
  → lib/graph/extract.ts (runExtraction)
      → lib/ai/prompts/extract.ts   (EXTRACT_SYSTEM_PROMPT, EXTRACT_USER_PROMPT)
      → lib/ai/schemas/extraction.ts (ExtractionSchema)
      → lib/graph/merge.ts          (findOrCreateConcept)
      → lib/graph/normalize.ts      (normalizeCanonicalName, normalizeRelationIds)
```

### 태그 분류 흐름

```
app/api/tags/classify/route.ts
  → lib/tags/classify.ts (scheduleTags → enqueueTags → runTag)
      → lib/tags/model.ts  (normalizeName, eligible, unclassified)
```

---

## 2. 영역별 현황과 위험 분석

### 2-1. 개념 중복·별칭

#### 현재 구현

`findOrCreateConcept` (merge.ts:6)는 두 단계로 중복을 처리한다.

1. **isSameAs 경로**: AI가 반환한 기존 개념 ID로 `findFirst({ where: { id, userId } })` → 일치 시 재사용.
2. **canonicalName 경로**: `mode: 'insensitive'` case-insensitive exact match.

별칭은 `extract.ts:120`에서 `name !== canonicalName`일 때 `ConceptAlias`에 저장된다.

#### 확인된 위험

**[W-1] React.js → React 별칭 미처리 가능성 (plausible)**

프롬프트 (`extract.ts:19–21`)에 명시된 예시:

- `'k8s' → 'Kubernetes'` ✓
- `'리액트' → 'React'` ✓
- `'React.js' → 'React'` **미명시**

AI가 `canonicalName: 'React.js'`를 반환하고 `isSameAs: null`로 주면 DB에 `React`와 별개 노드로 생성된다. `React.js`와 `React`는 대소문자 exact match도 통과하지 못한다.

```
# 재현 시나리오 (단위 테스트 가능)
1. concept(canonicalName='React') 생성
2. AI 응답: { name: 'React.js', canonicalName: 'React.js', isSameAs: null }
3. findOrCreateConcept 호출 → 'React.js'와 'React'는 insensitive match 실패
4. 신규 Concept(canonicalName='React.js') 생성 → 중복 노드
```

**[W-2] 100개 초과 시 isSameAs 목록 잘림 (confirmed)**

`extract.ts:76`: `take: 100` — 개념이 100개 넘으면 목록에 없는 개념은 isSameAs 매칭 불가. AI가 목록에 없는 기존 개념을 신규로 생성할 수 있다.

```
# 재현 시나리오
1. 사용자가 110개 개념 보유
2. 101~110번째 개념은 프롬프트에 미포함
3. 그 중 'Redis' 재언급 시 isSameAs=null, canonicalName 소문자 무시 match로만 처리됨
   → canonicalName이 동일하면 merge.ts 2단계에서 잡히므로 실제 중복 가능성 낮음
   → 단, name이 다른 별칭('RDB') 케이스에서 isSameAs가 없으면 신규 생성
```

**[W-3] 동시 삽입 race condition (theoretical)**

`findOrCreateConcept`는 tx 내에서 `findFirst` → `create`를 수행하나, `@@unique([userId, canonicalName])` 는 대소문자 구분한다. PostgreSQL `mode: 'insensitive'` 조회가 Prisma에서 `ILIKE`로 변환되나, DB unique constraint는 case-sensitive → 동시 요청 시 `React`와 `react` 두 행이 생길 수 있다.

현재 발생 빈도: 단일 사용자가 같은 개념을 동시에 두 대화에서 언급할 때만 발생. 낮음.

---

### 2-2. 태그 동의어 처리

#### 현재 구현

`model.ts:16`:

```ts
export const normalizeName = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ')
```

`classify.ts:97`:

```ts
const name = normalizeName(raw)
return [name.toLowerCase(), name] // key: lowercase, value: 원본 케이스 보존
```

DB unique: `@@unique([userId, normalizedName])` where `normalizedName = name.toLowerCase()` (소문자 적용됨, classify.ts:98).

#### 확인된 위험

**[W-4] 프런트엔드 vs 프론트엔드 분리 (confirmed)**

`normalizeName`은 `ㅡ` 위치 차이를 처리하지 않는다:

- `'프론트엔드'.normalize('NFKC')` = `'프론트엔드'`
- `'프런트엔드'.normalize('NFKC')` = `'프런트엔드'`

두 값의 `toLowerCase()`도 다르므로 DB에 별개 `Tag`로 저장된다. 프롬프트가 "기존 태그 정확히 재사용"을 요구하지만, AI가 기존 태그 목록에서 `프론트엔드`를 보고 `프런트엔드`를 반환하는 걸 막지 못한다.

```
# 재현 시나리오 (단위 테스트 가능)
1. tag(name='프론트엔드', normalizedName='프론트엔드') 생성
2. AI 응답: { tags: ['프런트엔드'] }
3. normalizeName('프런트엔드') = '프런트엔드' → '프런트엔드'.toLowerCase() = '프런트엔드'
4. findUnique({ userId_normalizedName: { userId, normalizedName: '프런트엔드' } }) → not found
5. 신규 Tag(name='프런트엔드') 생성 → 동의어 분리
```

**[W-5] 프롬프트가 기존 태그를 그대로 주지 않음 (confirmed)**

`classify.ts:81–83`:

```ts
prompt: JSON.stringify({
  ...
  existingTags: tags.map((tag) => tag.name),
})
```

기존 태그는 name 배열로 전달되며, AI는 이를 참고해 "정확히 재사용"해야 한다. 하지만 모델이 목록을 참고하지 않고 의미적으로 가장 자연스러운 형태를 반환할 수 있다. 현재 테스트(`tags.test.ts:34`)는 이미 존재하는 태그를 AI가 반환하는 케이스만 검증하며, **AI가 기존과 다른 동의어를 반환하는 케이스는 테스트 없음**.

---

### 2-3. 관계 출처 근거 품질

#### 현재 구현

- 프롬프트 (`extract.ts:27–29`): "단순히 같이 언급됐다는 이유만으로 관계를 생성하지 않는다. 명확한 기술적 의존·상속·구성 관계만 추출한다."
- 각 `ConceptRelation`에 `sessionId`와 `messageId`(assistantMessageId) 저장.
- `sourceType: 'extracted'` 고정 (inferred는 현재 미사용).

#### 확인된 위험

**[W-6] 관계 label 정확성 테스트 없음 (gap)**

`extract.test.ts`의 단일 관계 테스트 (`label: 'uses'`)는 AI mock 고정값으로 검증한다. 실제 AI가 `uses` vs `requires` vs `enables`를 혼용하는 케이스, 또는 근거 없는 관계를 생성하는 케이스의 테스트가 없다.

**[W-7] messageId null 케이스 — 현재 없음 (low risk)**

`extract.ts:166`: `messageId: assistantMessageId` 항상 설정. `ConceptRelation.messageId`의 `onDelete: SetNull` 처리 덕분에 메시지 삭제 후에도 관계가 보존된다. 출처 추적은 가능하나, 메시지 삭제 후 출처 표시 UI가 없으면 사용자에게 "근거 없는 관계"처럼 보일 수 있다.

---

## 3. 테스트 매트릭스

| ID  | 항목                                | 현재 테스트        | 추가 필요 테스트                                                                            | 파일              |
| --- | ----------------------------------- | ------------------ | ------------------------------------------------------------------------------------------- | ----------------- |
| T-1 | React.js → React 별칭 처리          | ❌ 없음            | AI mock: `{ name:'React.js', canonicalName:'React.js', isSameAs:null }` → concept 중복 없음 | extract.test.ts   |
| T-2 | isSameAs로 기존 개념 재사용         | 간접적 (반복 추출) | explicit: 기존 concept ID를 isSameAs로 반환 → 신규 미생성                                   | extract.test.ts   |
| T-3 | 프런트엔드 vs 프론트엔드 분리       | ❌ 없음            | 기존 tag '프론트엔드' 존재 시 AI가 '프런트엔드' 반환 → 별개 tag 생성 여부 확인              | tags.test.ts      |
| T-4 | 100개 초과 개념 목록 잘림           | ❌ 없음            | 101개 concept 생성 후 101번째와 같은 canonicalName 추출 → merge 경로 확인                   | extract.test.ts   |
| T-5 | 태그 재사용 — 기존 name 정확히 반환 | ✅ 있음 (T1)       | —                                                                                           | tags.test.ts      |
| T-6 | 관계 label 품질 (uses vs requires)  | ❌ 없음            | mock 다양한 label 케이스 → 저장 label 확인                                                  | extract.test.ts   |
| T-7 | undirected 관계 sourceId 정규화     | 간접적             | explicit: src > tgt → sourceConceptId < targetConceptId                                     | normalize.ts unit |

---

## 4. 우선순위와 최소 수정안

### 즉시 (높은 중복 위험)

**[P-1] W-1 완화: 프롬프트에 React.js 예시 추가**

`lib/ai/prompts/extract.ts:21` 한 줄 추가:

```ts
// 현재:
- '리액트' → 'React', '자바스크립트' → 'JavaScript', 'k8s' → 'Kubernetes'

// 수정:
- '리액트' → 'React', 'React.js' → 'React', '자바스크립트' → 'JavaScript', 'k8s' → 'Kubernetes'
```

단독 변경으로 API 계약 변경 없음.

**[P-2] W-4 완화: normalizeName에 한국어 동의어 정규화 추가**

`lib/tags/model.ts`:

```ts
// 현재:
export const normalizeName = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ')

// 수정안 (프런트엔드 → 프론트엔드 등 ㅡ 변이 처리):
export const normalizeName = (name: string) =>
  name
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/프런트/g, '프론트')
```

단, 이 방식은 케이스별 패치이므로 더 견고한 접근은 `existingTags` 프롬프트에 `normalizedName`도 함께 전달해 AI가 normalized key로 비교하도록 하는 것.

### 중기 (커버리지 갭)

**[P-3] T-1, T-3 테스트 추가** — 위 재현 시나리오를 단위 테스트로 작성. 실제 AI 호출 없이 mock으로 검증 가능.

**[P-4] W-2 완화: 100개 제한 상향 또는 최근 N개 + 관련 개념 우선**  
현재 `take: 100` + `orderBy: { updatedAt: 'desc' }`. 현재 대화에 나온 개념과 canonicalName이 겹치는 개념을 우선 포함하는 로직으로 개선 가능. API 계약 변경 없음.

---

## 5. API 계약 변경 필요 여부

| 항목                    | 계약 변경                                                            |
| ----------------------- | -------------------------------------------------------------------- |
| P-1 프롬프트 수정       | 없음                                                                 |
| P-2 normalizeName 수정  | 없음 (DB `normalizedName` 기존 행에는 영향 없음, 신규 태그부터 적용) |
| P-3 테스트 추가         | 없음                                                                 |
| P-4 개념 목록 쿼리 개선 | 없음                                                                 |

---

## 6. 구현 단계별 소유 파일

| 단계 | 파일                        | 작업                      |
| ---- | --------------------------- | ------------------------- |
| 1    | `lib/ai/prompts/extract.ts` | P-1: React.js 예시 추가   |
| 1    | `lib/graph/extract.test.ts` | T-1, T-2, T-4 테스트 추가 |
| 2    | `lib/tags/model.ts`         | P-2: normalizeName 개선   |
| 2    | `lib/tags/tags.test.ts`     | T-3 테스트 추가           |
| 3    | `lib/graph/extract.ts`      | P-4: 개념 목록 쿼리 개선  |

---

## 7. 구현 결과 (2026-12-06)

### 완료

| 항목            | 구현                                                                                        | 테스트           |
| --------------- | ------------------------------------------------------------------------------------------- | ---------------- |
| W-1 alias 조회  | `merge.ts`에 `ConceptAlias` case-insensitive 조회 추가                                      | ✅ 통과          |
| W-4 동의어 태그 | `model.ts` `TAG_SYNONYM_GROUPS` + `resolveTagSynonyms`; `classify.ts` synonym fallback 조회 | ✅ 통과          |
| W-1 프롬프트    | `extract.ts` React.js 예시 추가, isSameAs 중요성 명시                                       | mock 환경과 무관 |

### 남은 한계

- **W-1 완전 해결 아님**: alias 조회는 이전에 한 번 이상 AI가 `name:'React.js', canonicalName:'React'`를 올바르게 반환한 적이 있어야 작동. 첫 등장 시 AI가 `isSameAs` 없이 `React.js`를 canonicalName으로 반환하면 여전히 중복 생성됨. 프롬프트 보완이 첫 등장 케이스의 완화책이나 보장은 아님.
- **W-4 동의어 범위**: `TAG_SYNONYM_GROUPS`에 정의된 케이스만 처리. 목록 외 동의어는 여전히 분리됨. 목록은 실사용 중 발견되는 대로 확장 필요.
- **W-2 (100개 목록 잘림)**: take: 100 그대로 유지. 개념이 100개 이상인 사용자에서 목록 외 개념의 별칭 케이스는 alias 조회로 부분 완화되나, 완전 해결이 아님.
- **W-6 (관계 label 의미 품질)**: mock 테스트로 파이프라인 저장만 검증. 실제 AI가 적절한 label을 선택하는지는 live 테스트로만 확인 가능.
