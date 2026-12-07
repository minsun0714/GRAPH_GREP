# GraphGrep API Specification

> 버전: 0.1.0 · 상태: 구현 계약 초안 (API 구현 완료를 뜻하지 않음)
> 기준: REQUIREMENTS.md의 결정 사항, TRD.md의 데이터 모델, SCREEN_SPEC.md의 화면 흐름.

## 1. 범위와 적용 기준

비로그인 체험, 개인 학습 공간, 위키 읽기·목록, 전체 그래프를 지원한다. 위키 생성·보완은 사용자가 선택한 개념에 직접 요청할 때만 수행하며, MVP에 위키 본문 편집 API는 없다.

기존 문서에 없는 경로·DTO·제한값·상태 전이·polling 주기는 이 문서에서 구체화한 **제안 계약**이다. 특히 TRD의 `PUT /api/wiki/:conceptId`는 본문 저장 API로 구현하지 않고 아래 생성 작업 API로 대체한다. SDK 내부 프로토콜을 외부 계약으로 노출하지 않는다.

남은 제품 결정 UD-009(대화 맥락 초과 시 제거 또는 요약)은 확정하지 않는다. MVP 안전 동작은 한도 초과 요청을 `CONTEXT_LIMIT_EXCEEDED`로 거절하고 새 대화를 안내하는 것으로 제안한다. 본 문서는 기존 문서를 소급 변경하지 않는다.

## 2. 공통 규칙

- 기준 경로 `/api`, 동일 출처 쿠키 인증. 요청 JSON은 `Content-Type: application/json`.
- 각 route는 먼저 인증 상태를 확인한다. 개인 데이터는 서버가 얻은 사용자 ID로 제한하며 요청의 `userId`를 신뢰하지 않는다.
- 공개 예외: Auth.js 자체 인증 경로와 `/api/draft`. 후자는 로그인 세션 대신 익명 소유권 쿠키를 검사한다. 예시 대화·그래프·위키는 정적 fixture로 제공하고 개인 데이터 API를 호출하지 않는다.
- 변경 요청은 Origin 검증 등 CSRF 방어를 적용한다. 인증 제공자의 콜백은 Auth.js의 검증 흐름을 따른다.
- ID는 불투명 문자열, 시간은 UTC ISO 8601, 빈 값은 `null`, 배열은 `[]`. 본문의 ID 예시는 축약 표현이다.
- 소유하지 않은 리소스와 존재하지 않는 리소스는 모두 404로 처리하여 존재 여부를 노출하지 않는다. 이는 기존 api-routes 규칙의 타 사용자 리소스 403에서 변경하는 제안이다.
- 개인 데이터·초안 응답은 `Cache-Control: no-store`. 로그에 질문 본문·쿠키·토큰을 남기지 않는다.
- 목록: `cursor?`, `limit?`(기본 20, 최대 100), `q?`(최대 100자). 불투명 cursor는 해당 필터와 정렬에만 유효하다. 총 개수는 보장하지 않는다.
- 문자열 길이는 Unicode code point 기준. 질문은 공백만 입력 불가, 최대 10,000자. 제목 1–100자, 개념명 1–100자, 개념 설명 최대 2,000자. 서버 검증이 최종 기준이다.

성공 응답은 `{ "data": ... }`, 목록은 `{ "data": [], "page": { "nextCursor": null } }`이다. DELETE 성공은 204, 본문 없음. 채팅 SSE와 Auth.js 소유 경로만 JSON envelope 예외다.

```json
{
  "error": "답변을 생성하고 있어요. 완료 후 다시 시도해 주세요.",
  "code": "GENERATION_IN_PROGRESS",
  "requestId": "req_123",
  "details": { "generationId": "gen_123" }
}
```

| HTTP    | 대표 code                                                                     | 클라이언트 처리                         |
| ------- | ----------------------------------------------------------------------------- | --------------------------------------- |
| 400     | VALIDATION_ERROR, INVALID_CURSOR                                              | 입력 수정; details.fields에 필드별 오류 |
| 401     | UNAUTHENTICATED                                                               | 초안 보존 후 로그인 안내                |
| 404     | NOT_FOUND, DRAFT_NOT_FOUND, WIKI_NOT_FOUND                                    | 빈 상태 또는 삭제 안내                  |
| 409     | GENERATION_IN_PROGRESS, IDEMPOTENCY_CONFLICT, RESOURCE_BUSY, VERSION_CONFLICT | 현재 상태 조회 후 사용자 액션           |
| 422     | CONTEXT_LIMIT_EXCEEDED, NO_SOURCE_MESSAGES, INVALID_RETRY_TARGET              | 새 대화 또는 유효한 대상 선택           |
| 429     | RATE_LIMITED                                                                  | Retry-After(초) 후 사용자 재시도        |
| 500/503 | INTERNAL_ERROR, AI_UNAVAILABLE                                                | 일반 오류 문구와 재시도                 |

## 3. 공통 DTO

아래 필드는 외부 DTO이며 DB 테이블과 일대일 대응하지 않는다. 필수 필드는 항상 반환하고 nullable은 명시한다.

```ts
type Session = {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  activeGenerationId: string | null
}
type Message = {
  id: string
  sessionId: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
}
type Generation = {
  id: string
  sessionId: string
  userMessageId: string
  assistantMessageId: string | null
  status: 'queued' | 'streaming' | 'completed' | 'failed' | 'cancelled'
  errorCode: string | null
  createdAt: string
  updatedAt: string
}
type Extraction = {
  id: string
  sessionId: string
  assistantMessageId: string
  status: 'pending' | 'running' | 'done' | 'failed'
  errorCode: string | null
}
type Source = {
  sessionId: string
  sessionTitle: string
  messageId: string | null
}
type WikiTarget = {
  conceptId: string
  wikiId: string
  sectionKey: string | null
  reason: 'explicit-section' | 'session-source' | 'first-section' | 'empty-document'
}
type GraphNode = {
  id: string
  name: string
  description: string
  position: { x: number; y: number } | null
  wikiTarget: WikiTarget | null
}
type GraphEdge = {
  id: string
  source: string
  target: string
  label: 'extends' | 'uses' | 'implements' | 'is-a' | 'part-of' | 'requires' | 'enables'
  direction: 'directed' | 'undirected'
  sourceType: 'extracted' | 'inferred'
}
type Graph = {
  revision: string
  nodes: GraphNode[]
  edges: GraphEdge[]
  extractions: Extraction[]
}
type WikiSummary = {
  id: string
  conceptId: string
  title: string
  updatedAt: string
}
type WikiSection = {
  id: string
  stableKey: string
  heading: string
  content: string
  order: number
  sources: Source[]
}
type Wiki = WikiSummary & {
  revision: string
  sections: WikiSection[]
  sources: Source[]
  target: WikiTarget
  sourceState: 'available' | 'none'
}
type WikiJob = {
  id: string
  conceptId: string
  sessionId: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  result: 'created' | 'updated' | 'unchanged' | null
  wikiId: string | null
  errorCode: string | null
}
```

WikiSection.content는 Markdown이다. 렌더러는 raw HTML 및 위험 URL을 차단한다. 부분 응답과 내부 프롬프트·모델 비밀정보는 DTO에 포함하지 않는다.

## 4. 계정과 인증

Google 로그인·로그아웃은 Auth.js의 클라이언트/서버 헬퍼를 사용한다. 제공자가 관리하는 `/api/auth/*`의 wire format을 이 문서에서 재정의하지 않는다.

| Method / 경로  | 응답 / 동작                                         |
| -------------- | --------------------------------------------------- |
| GET /api/me    | 200 `{data:{id,name,image}}`; name/image는 nullable |
| DELETE /api/me | 204; 사용자 및 모든 학습 데이터 삭제, 쿠키 만료     |

계정 삭제는 진행 중인 작업을 취소하고 삭제 이후 작업 결과가 다시 저장되지 않도록 한다. 완료되지 않은 삭제를 204로 응답하지 않는다.

## 5. 비로그인 초안과 로그인 복귀

`draft-token`은 서버가 발급하는 무작위 HttpOnly·Secure(운영)·SameSite=Lax 쿠키다. draftId만으로 초안을 읽거나 전송할 수 없다. DB에는 토큰 해시를 저장하며 Auth.js 세션과 분리한다.

| Method / 경로     | 요청                                  | 응답                                    |
| ----------------- | ------------------------------------- | --------------------------------------- |
| POST /api/draft   | `{question,intent:"send"\|"restore"}` | 201 `{data:Draft}`; 쿠키 발급           |
| GET /api/draft    | 없음; 쿠키로 식별                     | 200 `{data:Draft}`                      |
| DELETE /api/draft | 없음                                  | 204; 초안과 쿠키 제거, 이미 없어도 성공 |

```ts
type Draft = {
  id: string
  question: string
  intent: 'send' | 'restore'
  status: 'pending' | 'sent'
  expiresAt: string
  delivery: { sessionId: string; userMessageId: string; generationId: string } | null
}
```

- POST는 IP별 고정 구간 제한(분당 10회·시간당 100회)을 적용한다. 초과 시 `429 RATE_LIMITED`와 `Retry-After`(초), 제한 검사 장애 시 `503 RATE_LIMIT_UNAVAILABLE`와 `Retry-After: 30`을 반환한다. 거절 시 기존 초안·쿠키는 변경하지 않는다. 상세 배포 조건은 `task/09-draft-rate-limit.md`를 따른다.
- POST는 최초 쿠키가 없어도 생성 가능하다. 기존 pending 초안은 새 초안으로 교체하고 기존 토큰을 무효화한다. sent 초안을 pending으로 되돌리지 않는다.
- GET의 쿠키 부재·만료·불일치는 404. pending은 생성 후 24시간, sent는 전송 접수 후 1시간 보관한다. 공개 POST에는 요청 크기 제한과 rate limit을 적용한다.
- 질문 전송으로 로그인하면 intent=send, 헤더 로그인에서는 intent=restore. restore는 입력창만 복원하며 자동 전송하지 않는다.
- send 복귀는 아래 POST /api/chat에 draftId를 보낸다. 새 세션 생성·사용자 메시지 저장·generation 생성·초안 sent 변경을 원자적으로 수행한다.
- 여기서 sent는 **질문이 서버에 접수됨**이며 AI 답변 완료를 뜻하지 않는다. 접수 전 실패는 pending 유지, 접수 후 AI 실패는 기존 generation/userMessageId로 재시도한다.
- 최초 접수 시 로그인 사용자에게 초안을 귀속한다. 반복 콜백·다른 탭도 같은 delivery를 얻으며 다른 계정은 접근할 수 없다. 프론트의 삭제 호출로 중복 방지를 구현하지 않는다.

## 6. 대화 목록과 메시지

| Method / 경로                  | 요청 / query      | 성공 응답                                                            |
| ------------------------------ | ----------------- | -------------------------------------------------------------------- |
| GET /api/sessions              | cursor, limit, q  | Session[]; updatedAt DESC, id DESC                                   |
| POST /api/sessions             | `{title?:string}` | 201 Session; 기본 제목 `새 대화`                                     |
| GET /api/sessions/:id          | 없음              | Session                                                              |
| PATCH /api/sessions/:id        | `{title:string}`  | Session                                                              |
| DELETE /api/sessions/:id       | 없음              | 204                                                                  |
| GET /api/sessions/:id/messages | cursor, limit     | Message[]; 최신 페이지부터 조회, 페이지 내부는 createdAt ASC, id ASC |

POST /api/sessions는 Idempotency-Key 필수. 사용자가 제목을 수정했다면 첫 답변 완료 후 자동 제목 생성이 덮어쓰지 않는다. 새 대화 화면 자체는 세션을 만들지 않아도 되며 첫 질문에서 원자적으로 생성할 수 있다.

세션 삭제는 메시지·세션 연결·위키 출처 연결을 제거하되 개념·관계·위키·설명 영역을 보존한다. 보존된 관계의 삭제된 출처 참조는 null 처리한다. 진행 중 채팅·추출·위키 작업은 취소 또는 무효화하여 삭제 후 결과가 저장되지 않게 한다.

## 7. 질문 전송과 답변 스트리밍

### POST /api/chat

`Idempotency-Key` 필수. 일반 전송과 초안 전송, 재시도 중 하나만 받는다.

```json
{ "sessionId": "session_1", "userMessage": "DNS는 어떻게 동작해?" }
```

- 일반 전송: `{sessionId?:string,userMessage:string}`. sessionId 생략 시 새 세션 생성.
- 초안 전송: `{draftId:string}`. 쿠키와 로그인 모두 필요하며 질문은 서버 초안에서 읽는다. draftId 자체에도 유일 전달 제약을 둔다.
- 답변 재시도: `{sessionId:string,retryOfGenerationId:string}`. 해당 세션의 가장 최근 사용자 메시지에 대한 failed/cancelled generation만 허용한다. 기존 사용자 메시지를 재사용하며 새로운 generation을 만든다. 완료 답변 재생성은 MVP 제외.

서버가 DB 이력을 주입한다. 검증·컨텍스트 한도·동시 생성 제한을 통과한 뒤 사용자 메시지와 generation을 저장하고 스트림을 연다. 같은 세션의 다른 활성 생성은 409. 중단·실패한 부분 답변은 DB 메시지로 저장하지 않는다.

### SSE 계약

성공 시 200 `text/event-stream`; fetch POST의 ReadableStream으로 소비한다. 아래는 **제품 전용 SSE**이며 AI SDK 기본 UIMessageStream과 동일한 포맷이 아니다. 백엔드는 provider 출력을 이 이벤트로 변환하고 프론트는 전용 parser를 사용한다.

```text
event: accepted
data: {"sessionId":"session_1","generationId":"gen_1","userMessageId":"msg_1"}

event: delta
data: {"generationId":"gen_1","seq":1,"text":"DNS는 "}

event: completed
data: {"generationId":"gen_1","assistantMessageId":"msg_2","extractionId":"ext_1"}

```

| 이벤트    | 필수 payload                                   | 의미                                   |
| --------- | ---------------------------------------------- | -------------------------------------- |
| accepted  | sessionId, generationId, userMessageId         | 질문 접수 완료, 최초 이벤트            |
| delta     | generationId, seq, text                        | seq는 1부터 증가, text를 순서대로 추가 |
| completed | generationId, assistantMessageId, extractionId | 답변 저장과 추출 작업 등록 완료        |
| failed    | generationId, code, message                    | 답변 생성 실패, 부분 답변 미저장       |
| cancelled | generationId                                   | 명시적 중단 확정                       |

completed/failed/cancelled 중 하나가 종결 이벤트이며 이후 연결을 닫는다. heartbeat는 `: ping` 주석으로 허용한다. 헤더 전송 전 실패는 JSON 오류, 전송 후 실패는 failed 이벤트다. 이벤트 없이 연결이 끊기면 성공/중단을 추측하지 않고 generation을 조회한다. 스트림 재연결·delta 재생은 MVP 제외다.

| Method / 경로                    | 요청 | 응답                         |
| -------------------------------- | ---- | ---------------------------- |
| GET /api/generations/:id         | 없음 | Generation                   |
| POST /api/generations/:id/cancel | `{}` | Generation; 상태 확정 후 200 |

소켓 연결 종료만으로 취소하지 않는다. 중단 버튼은 cancel API를 호출한다. 완료와 취소 경합은 서버의 원자적 상태 전이로 결정하며 이미 completed이면 저장된 답변을 유지한다. 이미 종결된 generation 취소는 현재 상태를 반환한다. 중단된 부분 문자열은 현재 화면에서만 임시 표시한다.

스트림 유실 시 2초 간격으로 generation을 조회하고 종결되면 messages를 다시 받는다. 작업에는 서버 측 실행 기한과 복구 처리가 필요하며 프로세스 종료 후 영구 streaming 상태를 남기지 않는다.

## 8. 멱등성과 동시성

- Idempotency-Key는 클라이언트 생성 UUID. 세션 생성·chat·위키 생성 작업·추출 재시도에 필수이며 누락 시 400.
- 범위는 `(userId, method, path, key)`. 요청 hash 및 생성한 리소스 참조를 최소 24시간 보관한다.
- 동일 키·동일 body는 같은 리소스를 반환한다. 동일 키·다른 body는 409 IDEMPOTENCY_CONFLICT. 동시에 들어온 최초 요청도 DB 유일 제약/트랜잭션으로 하나만 실행한다.
- **chat 재호출만 예외적으로 SSE 대신 200 JSON** `{data:Generation,replayed:true}`를 반환한다. 클라이언트는 Content-Type을 먼저 확인하고 generation/messages 조회로 복구한다. 다른 키라도 이미 sent인 draftId는 기존 delivery의 generation을 반환한다.
- 전송 결과 불명확 시 같은 키를 사용한다. AI 실패 후 사용자가 명시적으로 재시도하면 새로운 키와 retryOfGenerationId를 보낸다.
- 세션별 활성 generation 1개, 개념별 활성 위키 작업 1개, 답변별 활성 추출 1개. 상태 조회만으로 중복을 방지하지 않고 서버에서 원자적으로 획득한다.

## 9. 그래프와 개념

| Method / 경로                   | 요청 / query                         | 응답                                                                 |
| ------------------------------- | ------------------------------------ | -------------------------------------------------------------------- |
| GET /api/sessions/:id/graph     | 없음                                 | Graph                                                                |
| GET /api/graph                  | q?                                   | Graph; 전체 사용자 그래프                                            |
| GET /api/concepts/:id           | sessionId?                           | `{id,name,description,sources:Source[],wikiTarget:WikiTarget\|null}` |
| PATCH /api/concepts/:id         | `{name?:string,description?:string}` | 개념 상세; 최소 한 필드 필수                                         |
| DELETE /api/concepts/:id        | 없음                                 | 204                                                                  |
| POST /api/extractions/:id/retry | `{}` + Idempotency-Key               | 202 Extraction                                                       |

개념 수정·삭제는 사용자 전역에 적용한다. 동일 대표명 충돌은 409이며 암묵적으로 병합하지 않는다. 개념 삭제는 연결 관계·세션 연결과 해당 개념의 위키·출처도 삭제하는 제안 정책이다. 화면에서 전역 영향 확인이 필요하다. 수동 개념 병합·관계 편집·좌표 영구 저장은 이 버전의 API 범위 밖이다.

그래프 노드 id는 Concept ID다. 세션 그래프의 위치는 SessionConcept 좌표 또는 null; 전체 그래프 좌표는 null로 반환하고 클라이언트가 배치한다. 관계가 여러 출처에서 반복되더라도 표시 엣지는 `(source,target,label,direction,sourceType)` 기준으로 통합한다. undirected는 양 끝 ID를 정규화한다.

MVP는 그래프 **polling**을 사용한다. pending/running 추출이 있을 때 2초 간격, 화면 비활성 시 중지, 재진입 시 즉시 조회한다. 채팅 완료와 위키 변경 후에도 즉시 재조회한다. revision은 노드·관계·위키 연결·추출 상태가 바뀌면 변경된다. 추출은 완성된 질문/답변 한 쌍 단위다. 실패 시 기존 그래프와 수동 재시도 버튼을 유지한다. retry는 failed에만 허용하며 다른 상태는 409다.

그래프 응답은 완전한 snapshot이고 페이지를 나누거나 임의로 잘라 반환하지 않는다. q는 이름/별칭에 맞는 노드와 그 노드 사이 엣지만 반환한다. 전체 그래프의 extractions는 `[]`이며 세션 그래프에는 해당 세션의 추출 상태를 반환한다. 대규모 그래프 제한·부분 로딩은 후속 계약이다.

### ⑥ 전체 그래프 구현 계약 (2026-12-06)

- `GET /api/graph`와 `/graph` 구현. 기존 Concept ID를 그대로 사용하며 같은 이름/별칭의 다른 ID를 조회 시 병합하지 않는다. TRD §13의 조회 시 중복 개념 통합 제안보다 이 계약을 우선한다.
- `q`는 생략/빈 문자열/공백이면 전체 조회. 최대 100 Unicode code points(공백 제거 전 검증), 앞뒤 공백 제거 후 이름·별칭의 **대소문자 무시 리터럴 부분 문자열**로 검색한다. `%`, `_`는 와일드카드가 아니다. 반복 q와 미지원 query 필드는 400이다. pagination/limit은 지원하지 않는다.
- 검색 결과의 두 끝이 모두 포함되는 관계만 반환한다. 표시 엣지는 `(source,target,label,direction,sourceType)`의 SHA-256으로 안정적인 ID를 만들고, undirected의 양 끝 ID를 사전순 정규화한다. 원본 관계 행을 수정하거나 지우지 않는다.
- 소유한 Concept 전체가 대상이며 SessionConcept·위키 유무로 제외하지 않는다. 관계는 userId와 양 끝 Concept 소유권을 모두 검사한다. 전체 그래프 `position=null`, `extractions=[]`.
- 일관된 읽기를 위해 RepeatableRead 트랜잭션을 사용한다. 데이터 수를 임의 제한하지 않는다. revision은 정렬된 응답 내용(이름·설명·관계·wikiTarget 포함)과 검색에 해당하는 개념의 별칭·출처 연결/제목을 해시한다. 같은 결과는 같은 revision이며 검색 결과별 revision이다. 추출 상태는 전체 그래프 DTO에 포함되지 않으므로 단독 추출 상태 변경은 전체 그래프 revision에 포함하지 않는다.
- `lib/wiki/target.ts`의 공통 배치 resolver로 실제 `wikiTarget`을 주입한 뒤 revision을 계산한다. 그래프와 target은 같은 RepeatableRead snapshot에서 읽는다. 전체 그래프 기본 target은 sessionId 없이 첫 문단(동일 order는 stableKey 순), 문단이 없으면 empty-document이며 위키가 없으면 null이다. 클라이언트는 섹션 선택을 하지 않는다.
- `ConceptSelection`은 `{conceptId, sessionId?, wikiTarget}`. 전체 그래프 노드 선택에는 sessionId를 **생략**, 특정 출처를 사용자가 선택한 경우에만 전달한다. 기본 선택은 실제 reader를 즉시 열고, 특정 출처 선택은 reader API에 해당 sessionId를 전달해 서버가 문단을 다시 결정한다. 위키가 없는 기본 선택은 설명·출처 패널을 유지하며 출처를 선택해 생성을 요청할 수 있다.
- 모든 응답(401/400/500 포함)은 JSON 및 `Cache-Control: no-store`. 서버 오류 상세는 로그에만 남긴다.
- 출처는 기존 `GET /api/concepts/:id`를 sessionId 없이 조회한다. 해당 GET에 검증/try-catch/no-store 오류 응답과 출처 소유권 필터를 보강했다. PATCH/DELETE 정책은 변경하지 않았다.
- 전체 화면은 진입·새로고침·창 포커스 복귀·네트워크 복귀 시 조회한다. 전체 DTO에는 진행 중 extraction 정보가 없으므로 세션 그래프의 2초 pending polling을 복제하지 않는다. 전체 그래프 query key는 `[graphs, global, q]`다. 위키 작업 완료·삭제의 공통 graphs invalidation으로 활성 전체 그래프도 다시 조회한다. 갱신 중 기존 canvas와 사용자 시점을 유지한다.

## 10. 위키 조회와 관련 문단 이동

| Method / 경로               | query                   | 응답                                   |
| --------------------------- | ----------------------- | -------------------------------------- |
| GET /api/wiki               | cursor, limit, q        | WikiSummary[]; createdAt DESC, id DESC |
| GET /api/wiki/:conceptId    | sessionId?, sectionKey? | Wiki                                   |
| DELETE /api/wiki/:conceptId | 없음                    | 204; 노드·관계 보존                    |

목록 기본 정렬은 최근 생성순(`createdAt DESC, id DESC`)이다. `limit`은 1~100 정수(기본 20), `q`는 최대 100자의 개념명 부분 일치 검색이다. `nextCursor`는 생성일·ID·사용자·검색어를 포함한 opaque 문자열이며 클라이언트는 해석하지 않고 그대로 전달한다. 정렬과 동일한 복합 keyset 조건으로 조회하므로 보완으로 updatedAt이 바뀌거나 직전 경계 위키가 삭제되어도 순서가 유지된다. 잘못된 커서·다른 검색/사용자 커서·잘못된 limit은 400이다. 이전 ID-only 커서는 호환되지 않으므로 목록 첫 페이지부터 다시 조회한다.

노드 선택 시 graph.wikiTarget으로 직접 위키를 연다. 별도 상세 화면에서 링크를 다시 누르게 하지 않는다. 조회 시 서버가 target을 다시 계산하여 오래된 그래프 snapshot도 복구한다.

대상 선택 순서는 다음과 같다.

1. 명시한 sectionKey가 해당 위키에 존재하면 그 섹션.
2. 현재 sessionId와 연결된 WikiSectionSource 중 원본 Message.createdAt이 가장 최근인 섹션.
3. 동률은 section.order ASC, stableKey ASC. 연결 없거나 sessionId 생략 시 order가 가장 작은 섹션.
4. 존재하지 않는 sectionKey는 404 대신 위 규칙으로 fallback하고 선택 결과를 반환한다. 위키가 없으면 WIKI_NOT_FOUND다.

존재하는 sectionKey를 명시한 경우 reason=explicit-section, 세션 출처로 선택하면 session-source, 첫 섹션으로 fallback하면 first-section이다.

내용 없는 위키는 sections=[], target.sectionKey=null, reason=empty-document로 반환하고 생성/재시도 상태를 표시한다. 생성 완료 작업은 최소 한 섹션을 보장한다. 모든 출처가 삭제되면 sources=[], sourceState=none으로 반환하고 깨진 링크를 만들지 않는다. 기존 섹션 보완은 stableKey를 유지한다.

명시한 sessionId는 먼저 소유권을 검증하며 다른 사용자의 세션은 404. 이미 삭제된 현재 세션으로 요청했을 때도 404이며 클라이언트가 sessionId 없이 다시 조회할 수 있다. 스크롤 위치·입력 초안·복귀 화면은 프론트 상태로 유지한다.

## 11. 위키 생성·보완 작업

AI 작업은 요청 연결과 수명을 분리한다. POST는 작업을 영속 등록한 뒤 202를 반환하며, 실행 기반 없이 단순 fire-and-forget으로 완료를 보장했다고 간주하지 않는다.

| Method / 경로                         | 요청                                   | 응답        |
| ------------------------------------- | -------------------------------------- | ----------- |
| POST /api/wiki/:conceptId/generations | `{sessionId:string}` + Idempotency-Key | 202 WikiJob |
| GET /api/wiki-jobs/:id                | 없음                                   | WikiJob     |

- sessionId와 conceptId는 본인 소유이고 해당 세션에 개념이 연결되어야 한다. 유효한 완료 대화가 없으면 422 NO_SOURCE_MESSAGES.
- 위키가 없으면 생성, 있으면 신규 세션 근거로 보완한다. 새로운 내용이 없더라도 출처를 연결하고 result=unchanged로 완료한다.
- 여러 개념 선택 시 개념별로 호출하여 각각 성공·실패를 표시한다. 일부 실패 때문에 성공한 위키를 롤백하지 않는다.
- 프론트는 2초 간격으로 작업 조회, 완료 후 위키·그래프 재조회. failed는 기존 위키를 보존하고 새 키로 수동 재요청한다.
- 개념별 작업 직렬화와 revision 검증으로 덮어쓰기를 방지한다. 문서·섹션·출처는 하나의 트랜잭션으로 반영한다.
- 작업 중 위키 삭제 요청은 409 RESOURCE_BUSY. 세션·계정·개념 삭제는 작업을 무효화한다. 완료 시 원본 존재/소유권/작업 유효성을 재검증한다.

## 12. 화면 연결과 검증 기준

첫 접속에서는 예시를 자동으로 열지 않는다. 무료 3회 질문은 미확정이므로 익명 채팅 API나 사용량 차감 계약을 추가하지 않는다. 기존 chat 인증과 draft의 경계를 유지한다.

| 화면 / 행동                     | 사용하는 계약                                                   |
| ------------------------------- | --------------------------------------------------------------- |
| 비로그인 빈 채팅·추천 질문 선택 | 로컬 입력만 변경, API 호출·자동 전송 없음                       |
| 명시적으로 연 예시 탐색         | 로컬 fixture, API 불필요                                        |
| 질문 후 로그인                  | draft → Auth.js → chat(draftId)                                 |
| 헤더 로그인                     | draft(intent=restore, 작성 내용 있을 때만) → Auth.js → sessions |
| 학습 공간 진입                  | session + messages + session graph                              |
| 질문·중단·실패 복구             | chat SSE + generation 조회/cancel                               |
| 노드 클릭                       | wikiTarget → wiki 조회 → sectionKey 앵커 이동                   |
| 위키 없음                       | 개념 설명 + 생성 버튼 → wiki job                                |
| 내 위키 / 전체 그래프           | wiki 목록 / graph                                               |

구현 수용 테스트는 최소 다음을 포함한다.

- 같은 질문 요청·OAuth 복귀가 중복되어도 세션과 사용자 메시지가 하나만 생성된다.
- 접수 전 실패한 초안은 pending, 답변 생성 실패한 초안은 sent와 복구 가능한 generation을 가진다.
- 헤더 로그인은 초안을 전송하지 않는다. 다른 쿠키/사용자는 해당 초안을 읽지 못한다.
- 스트림 단절 후 조회로 완료/실패를 복구하고, 중단 답변은 저장·추출하지 않는다.
- 같은 세션의 동시 생성은 하나만 허용한다. 다른 사용자의 리소스에는 접근하지 못한다.
- 노드에서 현재 세션에 맞는 문단으로 바로 이동하고, 삭제된 섹션 링크는 fallback한다.
- 세션 삭제 후 개념·관계·위키가 남고, 늦게 끝난 작업이 삭제된 데이터를 복원하지 않는다.
- 위키 생성 실패·추출 실패가 기존 문서·그래프를 지우지 않는다.

## 13. 구현 전 동기화할 문서

본 명세를 채택할 때 TRD의 API 목록에 생성 작업·취소·재시도 경로를 반영한다. `.codex/rules/api-routes.md`에는 초안/인증 공개 경로, SSE 응답 예외, 타 사용자 리소스 404 정책을 반영해야 한다. 개념 전역 삭제의 위키 cascade와 컨텍스트 한도 초과 거절은 REQUIREMENTS에 추가할 제안이다.

내구성 있는 작업 실행 방식, 실제 모델별 컨텍스트 한도, 운영 rate limit 수치는 배포 환경에 맞춰 별도로 설정한다. 이 문서에서 API 구현이나 해당 기반의 존재를 전제하지 않는다.

## 프론트엔드 페이지 이동 계약 (위키 독립 페이지 후속)

- `/wiki`: 내 위키 목록·검색·삭제. 검색어 `q`는 URL에 보관한다.
- `/wiki/:conceptId`: 실제 위키 읽기. 선택적인 `sessionId`는 사용자 선택 출처이며 기본 전체 그래프 이동에는 없다. `from`은 검증된 내부 복귀 경로다. `sourceSessionId`/`messageId`는 원본 대화 미리보기 상태다. 질문/대화 본문은 URL에 넣지 않는다.
- `/graph`: 채팅 사이드바 없는 독립 전체 그래프. 위키와 canvas를 분할하지 않는다.
- 모든 페이지는 기존 인증을 적용한다. API와 문단 target resolver 계약은 그대로다. 페이지 이동·새로고침만으로 생성/보완을 실행하지 않는다.
- 진행 중 작업은 authenticated layout에서 관찰하고 완료 후 기존 query invalidation을 수행한다. 자세한 UX·검증: `docs/task/05-wiki-pages-ux.md`.

## 14. 수동 대화 정리·선별 저장 (2026-12-06 변경)

이 절은 앞선 자동 추출·전체 개념 집계 설명보다 우선한다.

- 채팅 완료는 답변만 저장하며 SSE completed.extractionId는 null이다. 자동 추출하지 않는다.
- `POST /api/sessions/:id/graph/extract`: 인증·동일 Origin 필요. 완료된 Generation의 정확한 질문/답변 쌍 중 추출 이력이 없는 것만 영속 등록한다. 202 `{data:{registeredCount}}`. 답변별 유일 제약으로 반복 요청에 안전하다. 실패한 기존 작업은 별도 retry API로 재시도한다.
- `GET /api/sessions/:id/graph`: 노드·관계에 `saved: boolean`, 노드에 선택적 `knowledgeStatus: pending|running|failed|ready`, snapshot에 `unprocessedCount: number`를 추가한다. 등록된 작업은 기존 polling으로 관찰한다.
- `PUT /api/sessions/:id/graph/selection`: `{conceptIds:string[]}`. 인증·동일 Origin 필요. 해당 세션에 속한 본인 개념만 허용하고 원자적으로 추가한다. 200 `{data:{conceptIds,jobs:WikiJob[]}}`. 개념·관계 저장과 위키 작업 등록을 한 트랜잭션으로 처리한다. 개념별 안정적인 작업 키와 활성 작업 유일 제약으로 반복·동시 호출에 안전하다. 위키가 있으면 재생성하지 않는다.
- 선택한 개념을 저장한 뒤, 양 끝 개념이 저장된 해당 세션 관계에 savedAt을 기록한다. 기존 저장 개념과 새로 선택한 개념의 관계도 함께 반영한다. 빈 conceptIds 배열은 이미 저장된 개념 사이의 새 연결만 반영한다. 다른 세션 관계나 미래 추출 관계를 자동 저장하지 않는다.
- `/api/graph`는 savedAt이 있는 노드·관계만 반환한다. 세션 삭제 후에도 선택 저장은 유지된다. 새 위키 생성 요청도 개념·관계 저장과 작업 등록을 원자적으로 처리하여 같은 생애주기를 따른다.
- 내 지식에 추가는 selection API 한 번으로 처리한다. 승인된 위키 작업은 공용 작업 모니터가 관찰한다. AI 생성 실패 시 저장한 개념·관계는 유지하며 기존 생성 API로 해당 개념만 재시도한다. 생성 실패를 이유로 selection을 재호출해도 중복 작업을 만들지 않는다. UI의 삭제는 개념 DELETE를 사용하여 지식 전체를 제거한다. 기존 위키 단독 DELETE는 호환 API로 유지하되 일반 UI에 노출하지 않는다.
- 기존 추출 데이터는 삭제하지 않는다. 새 savedAt 필드의 초기값은 null이므로 기존 개념도 세션 그래프에서 선택해야 전체 그래프에 표시된다.
- 실행은 waitUntil로 요청 이후 수명을 연장하지만 외부 내구성 큐는 아니다. 서버 종료·시간 초과는 기존 stale→failed 복구와 사용자 재시도로 처리한다.

화면: 채팅 헤더의 `대화 정리하기` → 확장형 모달. 기존 결과가 있으면 `그래프 보기`로 재호출 없이 열고, `새 대화 반영`으로 추가 답변만 처리한다. `선택해서 추가` 모드와 위키 읽기 모드를 구분한다. 닫기/Escape는 채팅 위치와 입력을 보존한다.

## 자동 주제 태그 — 2026-12-06

태그 수동 편집 API는 제공하지 않는다. GET /api/tags는 사용자 소유의 저장된 지식에 연결된 주제를 data: [{id,name,count}]로 반환하고 pending, remaining, ready로 자동 분류 상태를 제공한다.

POST /api/tags/classify는 인증된 화면에서 자동 호출하며 동일 출처 Origin을 검증한다. 미분류 지식 최대 8개를 등록해 202 {accepted}를 반환한다. 새 지식 저장과 위키 생성 접수에서도 자동 등록한다. 지식당 1~3개, 배치당 동시 AI 호출 3개, 실패 시 최소 1분 간격·최대 3회로 제한한다. 실패는 지식·위키 저장을 롤백하지 않으며 실행 토큰으로 중복·오래된 결과를 차단한다.

GET /api/graph 및 GET /api/wiki의 tag는 단일 태그 ID다. 없으면 전체를 조회한다. 기존 검색어 q와 AND로 적용하며, 위키 커서는 사용자·검색어·태그가 달라지면 거절한다. 다른 사용자 태그는 조회 범위를 넓히지 않는다.

위키 상세 GET /api/wiki/:conceptId 응답에는 해당 개념의 자동 태그 `tags: { id, name }[]`를 포함한다. 태그가 없으면 빈 배열이다.
