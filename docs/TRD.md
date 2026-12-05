# GraphGrep TRD (Technical Requirements Document)

> **문서 버전:** 0.1.0  
> **최종 수정:** 2026-12-05  
> **상태:** 초안  
> **참조 문서:** `docs/PRD.md`  
> **REQUIREMENTS.md:** 존재하지 않음. PRD.md의 MVP 기능 범위를 요구사항 기준으로 사용.  
> **확정 기술 스택:** AGENTS.md 기준 (Next.js 16.5.0, Auth.js v5, Neon Postgres, Prisma, Vercel AI SDK, ReactFlow). 검토 후보 기술과 충돌 시 확정 스택을 우선한다.

---

## 1. 기술 목표 및 제약 사항

### 기술 목표

| 목표                                                  | 연결 요구사항         |
| ----------------------------------------------------- | --------------------- |
| AI 대화에서 개념·관계를 구조화된 데이터로 추출        | PRD 목표 1, 3단계     |
| 세션 그래프와 전체 그래프가 공유하는 데이터 모델 설계 | PRD 목표 1·3, 3·5단계 |
| 위키 자동 생성 및 개념 단위 보완 가능 구조            | PRD 목표 2, 4단계     |
| 추출 품질과 AI 호출 비용의 측정 가능성 확보           | PRD 기술 리스크       |

### 제약 사항

- **개발 인원:** 1인. 복잡한 운영 부담을 최소화해야 한다.
- **초기 사용자 규모:** 소수. 대규모 트래픽 대응보다 기능 완성도가 우선이다.
- **확정 기술 스택:** Next.js 16.5.0 풀스택 모노리스. 마이크로서비스, 별도 백엔드 서버, 메시지 브로커는 도입하지 않는다.
- **AI 비용:** 호출 수와 토큰 사용량을 추적하고 불필요한 중복 호출을 방지해야 한다.
- **검증되지 않은 성능 수치 사용 금지:** 목표 수치는 MVP 사용 후 측정 기반으로 보정한다.

---

## 2. 기능·비기능 요구사항 대응 전략

### 기능 요구사항 대응

| PRD 단계            | 핵심 기술 과제                        | 대응 전략                                             |
| ------------------- | ------------------------------------- | ----------------------------------------------------- |
| 1단계 (인증)        | 사용자별 데이터 격리                  | Auth.js v5 세션 + DB 쿼리에 userId 조건 강제          |
| 2단계 (채팅)        | 스트리밍 응답, 대화 맥락 유지         | Vercel AI SDK `streamText`, messages 배열 전달        |
| 3단계 (세션 그래프) | 개념·관계 추출, 노드 중복 통합        | AI `generateObject` + 구조화 출력, LLM 기반 개념 병합 |
| 4단계 (위키)        | 위키 자동 생성, 기존 위키 보완        | AI 생성 + 개념 단위 위키 저장, 중복 판단 LLM          |
| 5단계 (전체 그래프) | 세션 간 개념 통합, 대규모 그래프 탐색 | Concept 전역 테이블 활용, 단계적 렌더링 전략          |

### 비기능 요구사항 대응

| 항목        | 요구사항                                | 대응                                  |
| ----------- | --------------------------------------- | ------------------------------------- |
| 응답성      | 채팅 답변 첫 토큰 ≤ 2초 (목표)          | 스트리밍 우선, SSE                    |
| 추출 비동기 | 그래프 추출이 채팅 UX를 블로킹하지 않음 | 스트리밍 완료 후 비동기 추출          |
| 데이터 격리 | 타 사용자 데이터 접근 불가              | 모든 쿼리에 userId 조건               |
| 비용 추적   | AI 호출당 토큰 수·모델 기록             | Vercel AI SDK usage 콜백 활용         |
| 품질 추적   | 추출에 사용된 프롬프트·모델 버전 기록   | Message에 extractionModelVersion 컬럼 |

---

## 3. 기술 스택 비교 및 선정 근거

### 3-1. 백엔드: Next.js API Routes vs Spring Boot

| 항목            | Next.js API Routes ✅     | Spring Boot (후보)  |
| --------------- | ------------------------- | ------------------- |
| 현재 상태       | **확정 (AGENTS.md)**      | 후보                |
| 운영 복잡도     | 단일 애플리케이션         | 별도 서버 운영 필요 |
| 1인 개발 적합성 | 높음                      | 낮음                |
| AI SDK 통합     | Vercel AI SDK 네이티브    | Spring AI 별도 학습 |
| 타입 공유       | 프론트·백 TypeScript 공유 | 불가                |

> **결정:** Next.js API Routes 유지. Spring Boot 전환 시 얻는 이점이 현재 규모에서 존재하지 않는다.

### 3-2. 그래프 저장소: PostgreSQL vs Neo4j

| 항목             | PostgreSQL ✅              | Neo4j (후보)             |
| ---------------- | -------------------------- | ------------------------ |
| 현재 상태        | **확정 (Neon via Prisma)** | 후보                     |
| 운영 비용        | Neon 무료 티어             | 별도 호스팅 필요         |
| 개발 복잡도      | Prisma ORM으로 통일        | Cypher 쿼리 별도 학습    |
| MVP 그래프 규모  | 수백~수천 노드             | 수백만 노드 이상 최적화  |
| 그래프 순회 쿼리 | 2–3 depth join으로 충분    | 복잡한 순회 필요 시 유리 |

> **결정:** PostgreSQL 유지. MVP 규모의 그래프는 RDB로 충분하다. 전체 그래프 순회가 복잡해질 경우 5단계 이후 Neo4j 마이그레이션을 재검토한다.

### 3-3. 벡터 검색: pgvector 도입 여부

| 항목                | 미도입 (MVP 기본) | pgvector 도입 (옵션)          |
| ------------------- | ----------------- | ----------------------------- |
| 개념 중복 판단 방식 | LLM 기반 판단     | 임베딩 유사도 사전 필터       |
| 추가 인프라         | 없음              | Neon pgvector 익스텐션 (무료) |
| 개발 비용           | 낮음              | 임베딩 생성·저장 로직 추가    |
| 적합 시점           | 1–4단계           | 5단계 (전체 그래프)           |

> **결정:** 1–4단계에서는 미도입. 5단계에서 개념 간 유사도 검색이 필요할 때 Neon pgvector 익스텐션을 활성화한다. Neon은 이미 pgvector를 지원하므로 별도 인프라 추가 없음.

### 3-4. 그래프 시각화: ReactFlow vs Cytoscape.js

| 항목        | ReactFlow ✅                 | Cytoscape.js (후보) |
| ----------- | ---------------------------- | ------------------- |
| 현재 상태   | **확정 (AGENTS.md)**         | 후보                |
| React 통합  | 네이티브                     | 별도 래핑 필요      |
| 커스텀 노드 | JSX로 자유롭게 구현 가능     | 제한적              |
| 대규모 성능 | 수천 노드에서 성능 저하 가능 | 더 나은 렌더링 성능 |

> **결정:** ReactFlow 유지. MVP 규모에서 성능 문제 발생 시 가상화(virtualization) 옵션 적용.

### 3-5. 인증: Auth.js v5 (확정)

Google OAuth 단독. GitHub, Kakao는 MVP 이후 요구에 따라 추가.

---

## 4. 시스템 아키텍처 개요

```mermaid
graph TB
    Browser["브라우저\n(React + ReactFlow)"]
    NextApp["Next.js 16 App\n(Server + API Routes)"]
    AuthJS["Auth.js v5\n(Google OAuth)"]
    NeonDB["Neon PostgreSQL\n(Prisma ORM)"]
    AIProvider["AI Provider\n(Claude / GPT)"]

    Browser -->|"SSE (chat stream)"| NextApp
    Browser -->|"REST (CRUD)"| NextApp
    NextApp -->|"OAuth callback"| AuthJS
    NextApp -->|"query / mutation"| NeonDB
    NextApp -->|"streamText / generateObject"| AIProvider
```

### 처리 흐름 (채팅 + 추출)

```mermaid
sequenceDiagram
    participant U as 브라우저
    participant A as Next.js API
    participant AI as AI Provider
    participant DB as Neon DB

    U->>A: POST /api/chat (message)
    A->>DB: Message 저장 (user)
    A->>AI: streamText (messages history)
    AI-->>U: SSE stream (토큰 단위)
    AI-->>A: stream 완료
    A->>DB: Message 저장 (assistant)
    A-->>U: stream 종료 이벤트 + extractionStatus: pending
    Note over A,DB: 비동기 추출 시작
    A->>AI: generateObject (개념·관계 추출)
    AI-->>A: 구조화 JSON
    A->>DB: Concept / ConceptRelation upsert
    A-->>U: SSE 또는 polling → 그래프 갱신
```

---

## 5. 도메인 및 모듈 구성

```
app/
├── (auth)/login/              # 로그인 페이지
├── (app)/
│   ├── layout.tsx             # Auth guard
│   ├── page.tsx               # 세션 목록
│   └── sessions/[id]/page.tsx # 채팅 + 세션 그래프
│   └── graph/page.tsx         # 전체 지식 그래프 (5단계)
└── api/
    ├── auth/[...nextauth]/    # Auth.js handler
    ├── sessions/              # 세션 CRUD
    ├── chat/                  # 스트리밍 채팅 + 추출 트리거
    ├── concepts/              # 개념 조회·수정
    └── wiki/                  # 위키 생성·조회·편집

lib/
├── auth.ts                    # Auth.js 설정
├── db.ts                      # Prisma 싱글톤
├── ai/
│   ├── provider.ts            # 모델 추상화 (env 기반)
│   ├── prompts/
│   │   ├── chat.ts            # 채팅 시스템 프롬프트
│   │   ├── extract.ts         # 개념·관계 추출 프롬프트
│   │   ├── merge.ts           # 개념 병합 판단 프롬프트
│   │   └── wiki.ts            # 위키 생성 프롬프트
│   └── schemas/
│       ├── extraction.ts      # Zod: 추출 결과 스키마
│       └── wiki.ts            # Zod: 위키 생성 결과 스키마
├── graph/
│   ├── extract.ts             # 추출 오케스트레이션
│   ├── merge.ts               # 개념 중복 판단 및 병합
│   └── normalize.ts           # 문자열 사전 정규화
└── wiki/
    ├── generate.ts            # 위키 초안 생성
    └── merge.ts               # 기존 위키 병합 판단
```

---

## 6. 인증 및 인가 전략

### 인증

Auth.js v5 + Google OAuth 2.0. Next.js App Router의 `auth()` 헬퍼로 서버 컴포넌트와 API route에서 세션 조회.

```
소셜 로그인 → Auth.js → Neon DB (Account, User 테이블) → JWT 세션 쿠키
```

### 인가

**모든 API route는 첫 번째 로직으로 세션 확인을 수행한다.**

```typescript
const session = await auth()
if (!session?.user?.id) return NextResponse.json({ error: '인증 필요' }, { status: 401 })
const userId = session.user.id
```

**모든 DB 쿼리에 userId 조건을 포함한다.** `userId` 없는 전체 조회 쿼리는 작성하지 않는다.

**회원 탈퇴:** User 삭제 시 하위 데이터(Session, Message, Concept, ConceptRelation, Wiki, WikiSection)를 Cascade Delete로 처리한다.

### OAuth 질문 초안 임시 저장

비로그인 사용자가 질문을 작성하고 전송 시 → Google OAuth 리디렉션 → 돌아왔을 때 질문 복원이 필요하다.

**인증 예외:** `/api/draft` (POST·GET·DELETE)는 로그인 없이 호출 가능한 유일한 API 예외다. 모든 다른 API는 여전히 auth 필수.

- **익명 식별:** `draft-token` 쿠키 (HttpOnly, SameSite=Lax, 24h TTL). Auth.js 세션과 별개.
- **저장:** `POST /api/draft { question: string }` → `{ draftId: string }` 반환. draftId는 멱등성 토큰으로 사용.
- **복원:** 로그인 완료 후 클라이언트가 `GET /api/draft` 호출 → 질문 복원.
- **중복 전송 방지:** 초안에 `status: pending | sent` 상태 관리. 질문 전송 성공 시에만 `sent`로 변경. OAuth 콜백이 반복되어도 `sent` 상태 초안은 재전송하지 않음.
- **전송 실패 시:** 초안 `status`는 `pending` 유지. 사용자에게 "다시 전송" 버튼 표시. 초안을 삭제하지 않음.
- **정리:** 24시간 후 자동 만료. `sent` 상태 초안은 1시간 후 정리.
- **보안:** draftId 없이 타인의 초안에 접근 불가. draft-token 쿠키 없는 요청은 404 반환.

---

## 7. 데이터 모델 설계 방향

### 핵심 설계 원칙

- **Concept는 사용자 단위 전역 테이블이다.** 세션이 아닌 사용자에 귀속되어, 여러 세션에서 같은 개념이 등장할 때 동일 Concept로 연결된다. 이 구조는 1–4단계에서 세션 그래프를 지원하고, 5단계 전체 그래프 통합 시 추가 마이그레이션 없이 활용된다.
- **ConceptRelation은 출처(세션)를 기록한다.** 여러 세션에서 같은 관계가 추출될 수 있으므로 sessionId를 보존한다.
- **추출된 관계와 AI 추론 관계를 sourceType으로 구분한다.**

### 엔티티 관계 개요

```mermaid
erDiagram
    User ||--o{ Session : owns
    User ||--o{ Concept : owns
    Session ||--o{ Message : contains
    Session ||--o{ SessionConcept : has
    Concept ||--o{ SessionConcept : linked_via
    Concept ||--o{ ConceptAlias : has
    Concept ||--o{ ConceptRelation : source_of
    Concept ||--o{ ConceptRelation : target_of
    Concept ||--o| Wiki : documented_by
    Wiki ||--o{ WikiSection : contains
    Wiki ||--o{ WikiSource : sourced_from
    WikiSection }o--o{ Message : sourced_from
    WikiSource }o--|| Session : contributed_by
    Session ||--o{ ConceptRelation : extracted_from
    Message ||--o{ ConceptRelation : sourced_from
```

### 주요 테이블 설계 방향

**Concept** (사용자별 전역 개념)

- `id`, `userId`, `canonicalName` (정규화된 대표 명칭), `description`, `createdAt`

**ConceptAlias** (추출된 원본 명칭 보존)

- `id`, `conceptId`, `alias`, `sessionId`
- 목적: "React", "리액트", "React.js"를 모두 보존하면서 하나의 Concept에 연결

**SessionConcept** (세션 ↔ 개념 연결)

- `id`, `sessionId`, `conceptId`, `x`, `y` (그래프 레이아웃), `createdAt`

**ConceptRelation** (개념 간 관계)

- `id`, `userId`, `sourceConceptId`, `targetConceptId`
- `label` (관계 유형, `RELATION_TYPES` enum 값만 허용 — 10절 참고)
- `direction` (directed / undirected)
- `sourceType` (extracted / inferred)
- `sessionId?` (nullable — 세션 삭제 시 SET NULL. 세션이 삭제되어도 관계 자체는 보존.)
- `messageId?` (nullable — 메시지(세션) 삭제 시 SET NULL.)
- `createdAt`

> **FK 삭제 동작:** `sessionId → Session(id) onDelete: SetNull`, `messageId → Message(id) onDelete: SetNull`. 세션 삭제 후 출처 불명 관계는 `sessionId = null`로 남아 보존된다.

**Wiki** (개념별 위키 문서)

- `id`, `userId`, `conceptId`, `aiModelVersion`, `promptVersion`, `updatedAt`
- **Wiki 단위 = Concept.** 하나의 개념에 하나의 Wiki 문서만 존재한다.
- 위키 생성은 사용자 수동 요청 시에만 실행된다. 세션 종료 시 자동 생성 없음.
- 노드 클릭 시 이동 대상: 세션 컨텍스트 기반 선택 (아래 §12 참고).

**WikiSection** (위키 설명 영역 — P0)

- `id`, `wikiId`, `stableKey` (UUID, 재정렬·편집 후에도 유지), `heading`, `content`, `order`, `createdAt`
- 목적: 노드 클릭 → 해당 문단 직접 이동 UX의 핵심 의존 요소.
- 여러 WikiSection 중 기본 이동 대상: 가장 작은 `order`의 WikiSection(첫 번째).

**WikiSectionSource** (설명 영역 ↔ 메시지 출처 연결)

- `id`, `wikiSectionId`, `messageId`, `sessionId`
- 목적: 각 설명 영역이 어느 세션·메시지에서 도출되었는지 추적. 위키에서 "원본 대화 보기" 기능의 근거.
- **노드 클릭 → 섹션 선택:** 세션 그래프에서 노드 클릭 시 해당 sessionId와 연결된 WikiSectionSource 중 가장 최근에 추가된 WikiSection으로 이동. fallback: WikiSection이 없거나 sessionId 연결이 없으면 첫 번째 WikiSection(최소 order).

> **FK 삭제 동작:** `sessionId → Session(id) onDelete: Cascade`, `messageId → Message(id) onDelete: Cascade`. 세션 삭제 시 WikiSectionSource 행이 삭제되지만 WikiSection 자체는 유지.

**WikiSource** (위키 문서 수준 기여 세션 추적)

- `id`, `wikiId`, `sessionId`, `messageId` (nullable — 세션 단위 기여는 messageId 없음)
- 목적: "이 위키 내용이 어느 세션에서 나왔는가"를 역참조. 문단 순서나 내용이 바뀌어도 세션 연결은 `WikiSource`로 유지.

> **FK 삭제 동작:** `sessionId → Session(id) onDelete: Cascade`. 세션 삭제 시 WikiSource 행이 삭제되지만 Wiki 자체는 유지.

**Message**

- `id`, `sessionId`, `role`, `content`, `createdAt`
- `extractionStatus` (pending / done / failed / skipped)
- `extractionModelVersion` (추출에 사용된 모델 버전)

> **[결정]** 세션 삭제 시 Concept, ConceptRelation, Wiki, WikiSection은 모두 보존된다. 해당 세션이 출처인 WikiSource, WikiSectionSource 참조만 제거된다.

---

## 8. API 및 통신 방식

### 통신 방식 선택

| 목적             | 방식                       | 이유                     |
| ---------------- | -------------------------- | ------------------------ |
| 채팅 스트리밍    | Server-Sent Events (SSE)   | Vercel AI SDK 기본 지원  |
| 그래프 갱신 알림 | Polling 또는 SSE 추가 채널 | MVP에서는 polling이 단순 |
| CRUD 작업        | REST (JSON)                | 표준적, 단순             |

### API 구조 (경로 설계 방향)

```
POST   /api/chat                        # 채팅 메시지 전송 + 스트리밍 응답
GET    /api/sessions                    # 세션 목록
POST   /api/sessions                    # 세션 생성
GET    /api/sessions/:id                # 세션 조회
PATCH  /api/sessions/:id                # 세션 제목 수정
DELETE /api/sessions/:id                # 세션 삭제
GET    /api/sessions/:id/messages       # 대화 이력
GET    /api/sessions/:id/graph          # 세션 그래프 (노드·엣지)
GET    /api/concepts/:id                # 개념 상세
PATCH  /api/concepts/:id                # 개념 편집 (사용자 수정)
GET    /api/wiki/:conceptId             # 위키 조회
PUT    /api/wiki/:conceptId             # 위키 저장·갱신
GET    /api/graph                       # 전체 그래프 (5단계)
POST   /api/draft                       # 비로그인 질문 초안 임시 저장 (OAuth 전)
GET    /api/draft                       # 초안 복원 (로그인 완료 후)
DELETE /api/draft                       # 초안 사용 완료 후 삭제
```

> 상세 API 명세(요청/응답 스키마, 에러 코드)는 별도 API 설계 문서의 책임으로 남긴다.

---

## 9. AI 채팅 및 대화 맥락 관리 전략

### 맥락 유지 방식

Vercel AI SDK의 `streamText`에 messages 배열을 전달한다. 클라이언트가 대화 이력을 보유하거나, 서버가 DB에서 조회한 이력을 주입하는 방식 중 **서버 주입 방식을 권장**한다.

```
클라이언트 → POST /api/chat { sessionId, userMessage }
서버 → DB에서 sessionId의 messages 조회 → AI에 전달
```

이유: 클라이언트가 전체 이력을 들고 있으면 요청 크기가 커지고, 클라이언트 조작 가능성이 생긴다.

### 컨텍스트 윈도우 초과 대응

**MVP에서는 미처리.** 세션이 길어질 경우(메시지 수 기준 임계값 설정)에 대한 전략은 아래와 같다:

| 방식                    | 특징                               |
| ----------------------- | ---------------------------------- |
| 오래된 메시지 단순 제거 | 구현 단순. 중요 맥락 손실 가능     |
| 요약 삽입               | 요약 AI 호출 추가. 맥락 보존       |
| pgvector RAG            | 관련 메시지 검색 주입. 복잡도 높음 |

> **[미결정]** 세션 길이 임계값과 맥락 처리 방식을 2단계 개발 완료 후 실사용 패턴 기반으로 결정한다.

### 채팅 시스템 프롬프트

`lib/ai/prompts/chat.ts`에 버전화하여 관리한다. 기술 개념 학습에 특화된 답변 스타일, 개념 설명 형식을 지정한다.

---

## 10. 핵심 개념 및 관계 추출 파이프라인

### 추출 트리거 시점

| 방식                     | 장점                          | 단점                         |
| ------------------------ | ----------------------------- | ---------------------------- |
| 메시지마다 추출          | 그래프 즉시 갱신              | AI 호출 증가, 중복 추출 위험 |
| 스트리밍 완료 후 추출 ✅ | 채팅 UX 블로킹 없음, 1회 추출 | 갱신에 약간의 지연           |
| 세션 종료 후 일괄 추출   | AI 호출 최소화                | 대화 중 그래프 갱신 불가     |

> **권장:** 스트리밍 완료 후 비동기 추출. 사용자는 채팅이 끝나면 그래프가 갱신되는 것을 확인한다.

### 추출 입력 단위

**메시지 쌍 단위(user + assistant 1턴)** 로 추출한다. 세션 전체를 매번 보내면 토큰 비용이 증가하고 중복 추출이 발생한다.

이미 추출된 개념 목록을 프롬프트에 함께 전달하여 AI가 중복 여부를 판단할 수 있도록 한다.

### 관계 타입 어휘 (Closed Vocabulary)

관계 레이블은 자유형식 문자열을 허용하지 않는다. LLM이 아래 목록에서만 선택하도록 Zod enum으로 강제한다.

```typescript
// lib/ai/schemas/extraction.ts
const RELATION_TYPES = [
  'extends', // 상속·확장 (TypeScript extends React.Component)
  'uses', // 의존·사용 (Kubernetes uses Docker)
  'implements', // 구현 (class implements interface)
  'is-a', // 분류·인스턴스 (Pod is-a Kubernetes resource)
  'part-of', // 구성 요소 (Node is part-of Cluster)
  'requires', // 선행 조건 (Kubernetes requires Container Runtime)
  'enables', // 가능하게 함 (Docker enables containerization)
] as const
```

자유형식 레이블("A는 B를 통해 C를 가능하게 한다")은 그래프 엣지로 의미 없는 문장이 된다. 닫힌 어휘로 강제하면 레이블 품질이 즉시 올라가고 그래프가 읽기 쉬워진다. 기술 도메인은 관계 패턴이 반복되므로 7가지로 충분히 커버된다.

> 어휘가 맞지 않는 관계는 추출하지 않는다. recall이 줄더라도 신뢰할 수 없는 엣지보다 없는 편이 낫다.

### 추출 결과 스키마 (Zod 예시)

```typescript
// lib/ai/schemas/extraction.ts
const ExtractionSchema = z.object({
  concepts: z.array(
    z.object({
      name: z.string(), // 추출된 원본 명칭 (예: "리액트")
      canonicalName: z.string(), // 영어 공식 명칭 (예: "React") — 프롬프트에서 강제
      description: z.string(),
      isSameAs: z.string().optional(), // 기존 개념 ID (중복 판단)
    })
  ),
  relations: z.array(
    z.object({
      source: z.string(), // canonicalName
      target: z.string(),
      label: z.enum(RELATION_TYPES), // 닫힌 어휘만 허용
      direction: z.enum(['directed', 'undirected']),
      sourceType: z.literal('extracted'),
    })
  ),
})
```

### 추출 파이프라인

```mermaid
flowchart TD
    A[메시지 쌍] --> B[문자열 사전 정규화\n대소문자, 공백 통일]
    B --> C[기존 Concept 목록 조회]
    C --> D[AI generateObject\n개념+관계 추출]
    D --> E{isSameAs 있음?}
    E -->|있음| F[기존 Concept에 Alias 추가]
    E -->|없음| G{유사 개념 존재 가능?}
    G -->|불확실| H[LLM 병합 판단]
    G -->|명확히 신규| I[새 Concept 생성]
    H -->|병합| F
    H -->|신규| I
    F --> J[SessionConcept 연결]
    I --> J
    J --> K[ConceptRelation upsert]
    K --> L[extractionStatus: done]
```

---

## 11. 세션 지식 그래프 생성 및 갱신 전략

### 세션 그래프 데이터 범위

세션 그래프 = 해당 sessionId와 연결된 SessionConcept + ConceptRelation(sessionId 필터)

**전용 그래프 테이블을 별도로 두지 않는다.** SessionConcept와 ConceptRelation 조회로 세션 그래프를 구성한다.

### 갱신 흐름

1. 추출 완료 → Concept upsert → SessionConcept upsert → ConceptRelation upsert
2. API: `GET /api/sessions/:id/graph` → 클라이언트 polling 또는 SSE 갱신 이벤트

### 중복 방지

동일 세션 내 같은 메시지 쌍이 반복 추출되는 것을 방지하기 위해 `Message.extractionStatus`를 확인한다. `done` 상태인 메시지는 재추출하지 않는다.

---

## 12. 위키 생성, 중복 판단 및 병합 전략

### 위키 생성 트리거

- **수동 전용:** 사용자가 그래프 노드 또는 개념 목록에서 "위키 만들기" 버튼을 직접 클릭.
- 자동 생성 없음. 세션 종료, 답변 완료 등 이벤트 기반 자동 트리거 없음.

### Wiki 단위 및 연결 규칙

**핵심 결정:** Wiki 저장 단위는 Concept이다. 세션은 위키 생성의 트리거이지 저장 단위가 아니다.

```
Concept ──(1:0..1)──▶ Wiki          개념마다 최대 1개 위키 문서
Wiki    ──(1:N)────▶ WikiSource     어느 세션이 이 위키에 기여했는지
WikiSource ────────▶ Session        원본 세션 역참조 (내용 바뀌어도 유지)
```

**예시 — 컨테이너가 두 세션에 등장하는 경우:**

1. Docker 세션에서 "Container" 개념 추출 완료 → 사용자가 그래프 노드 선택 → "위키 만들기" 클릭 → Wiki 없음 → 초안 생성 → WikiSource(wikiId, dockerSessionId) 저장
2. K8s 세션에서 "Container" 추가 등장 → 사용자가 "위키 만들기" 클릭 → Wiki 있음 → 보완 → WikiSource(wikiId, k8sSessionId) 추가
3. Docker 세션 그래프에서 Container 노드 클릭 → WikiSectionSource에서 dockerSessionId 연결 섹션 조회 → 해당 섹션으로 이동
4. K8s 세션 그래프에서 Container 노드 클릭 → k8sSessionId 연결 섹션(보완된 내용)으로 이동

### 위키 생성 흐름

```mermaid
flowchart TD
    A[사용자가 개념 선택 → 위키 만들기 클릭] --> B[선택한 Concept 확인]
    B --> C{각 Concept에 Wiki 존재?}
    C -->|없음| D[AI: 세션 대화 기반 위키 초안 생성]
    C -->|있음| E[AI: 기존 Wiki + 신규 세션 대화 비교]
    E --> F{추가할 내용 있음?}
    F -->|있음| G[AI: 기존 Wiki에 내용 보완]
    F -->|없음| H[WikiSource만 추가]
    D --> I[Wiki 저장 + WikiSource 추가 + promptVersion 기록]
    G --> I
    H --> I
```

### 위키 편집

MVP에서는 위키 편집 기능을 제공하지 않는다. 위키는 AI 생성·보완 전용으로 동작한다.

- `isUserEdited` 플래그 불필요 (편집 없음).
- 편집 기능은 1차 릴리즈 이후 별도 설계한다.

---

## 13. 전체 지식 그래프 통합 전략

> **구현 시점:** 5단계. 1–4단계에서는 데이터 모델만 준비하고 기능을 구현하지 않는다.

### 통합 가능한 이유

Concept는 이미 사용자 단위 전역 테이블이다. 1–4단계에서 쌓인 Concept와 ConceptRelation을 sessionId 필터 없이 조회하면 전체 그래프가 된다.

### 추가 구현 항목 (5단계)

- **세션 간 개념 중복 통합:** 같은 개념이 세션마다 별도 Concept로 등록되어 있을 경우 병합. 개념 정규화 전략(14절) 적용.
- **전체 그래프 렌더링:** 노드 수 증가 시 클러스터링 또는 필터링 UI 필요.

### 실시간 계산 vs 저장·갱신 비교

| 방식                 | 특징                                                  |
| -------------------- | ----------------------------------------------------- |
| 실시간 계산 ✅ (MVP) | 항상 최신 데이터. 쿼리 비용은 작은 규모에서 무시 가능 |
| 별도 캐시 테이블     | 대규모 성능 최적화. MVP에서는 불필요한 복잡도         |

> **결정:** 5단계 MVP에서는 실시간 계산. 그래프 규모가 커져 성능 문제가 실측될 때 캐시 전략을 도입한다.

---

## 14. 개념 식별 및 정규화 전략

동일 개념을 여러 명칭으로 표현하는 것("React", "리액트", "React.js")을 처리하는 것이 핵심 품질 과제다.

### 핵심 원칙: 중복 문제는 추출 프롬프트에서 해결한다

매칭 알고리즘을 복잡하게 만들기 전에, **추출 단계에서 canonicalName을 항상 영어 공식 명칭으로 강제**하면 한국어↔영어 중복 문제가 프롬프트 레벨에서 해결된다.

```
프롬프트 지시:
"canonicalName은 반드시 해당 기술의 영어 공식 명칭으로 작성한다.
대화에서 어떤 표현을 사용했든 canonicalName은 표준 영어 명칭을 쓴다.
예) '리액트' → React / '자바스크립트' → JavaScript / 'k8s' → Kubernetes"
```

이 접근의 효과:

- `name: "리액트"`, `canonicalName: "React"` → DB에서 `canonicalName = "React"`로 exact match
- 한국어·약어·버전 표기가 섞여도 canonicalName 기준으로 단일 Concept에 연결
- "리액트"는 ConceptAlias에 보존되어 사용자가 어떤 표현을 썼는지 추적 가능

### 접근 방식 비교

| 방식                           | 정확도             | 비용                    | 속도 | 적합 시점        |
| ------------------------------ | ------------------ | ----------------------- | ---- | ---------------- |
| 프롬프트 canonicalName 강제 ✅ | 높음 (기술 도메인) | 없음 (추출 호출에 포함) | 빠름 | 1–4단계 핵심     |
| 문자열 정규화 (소문자, 공백)   | 낮음               | 없음                    | 빠름 | 보조 전처리      |
| 임베딩 유사도 (pgvector)       | 중간               | 임베딩 생성 비용        | 중간 | 5단계            |
| LLM 별도 병합 판단             | 높음               | 추가 AI 호출            | 느림 | 엣지 케이스 대응 |

### 권장 전략 (단계별)

**1–4단계:**

1. 추출 프롬프트에서 `canonicalName` = 영어 공식 명칭 강제
2. `canonicalName` 기준 exact match로 기존 Concept 조회 (대소문자 무시)
3. exact match 실패 시, 기존 Concept 목록을 LLM에 전달해 병합 여부 판단 (엣지 케이스)
4. 사용자가 직접 노드를 병합·삭제할 수 있는 UI 제공 (최후 안전망)

**5단계 (추가):** 5. pgvector 임베딩 유사도 사전 필터 → LLM 호출 대상 범위 축소

### 동음이의어 처리

같은 이름이지만 의미가 다른 개념 (예: "Spring" = 계절 vs 프레임워크)은 LLM 판단 단계에서 맥락(세션 대화 내용)을 함께 전달하여 구분한다. 구분된 경우 별도 Concept를 생성하고 canonicalName에 맥락을 명시한다 (예: "Spring (Framework)").

---

## 15. 비동기 작업 및 상태 관리

### 추출 작업의 비동기 처리

Next.js App Router에는 내장 작업 큐가 없다. MVP에서는 **fire-and-forget 패턴**을 사용한다.

```
POST /api/chat → 스트리밍 응답 → 완료 → 추출 함수 호출 (await 없이)
```

추출 실패는 `Message.extractionStatus = 'failed'`로 기록하고, 사용자가 재시도하거나 다음 메시지 처리 시 함께 처리한다.

> **[미결정]** 추출 실패 재시도 자동화(cron, 재시도 큐)는 운영 중 실패 빈도를 보고 도입 여부를 결정한다.

### 클라이언트 상태 관리

| 상태        | 위치                                           |
| ----------- | ---------------------------------------------- |
| 채팅 메시지 | Vercel AI SDK `useChat` 훅                     |
| 세션 그래프 | 서버에서 polling 또는 SSE로 수신 후 로컬 state |
| 세션 목록   | Server Component (캐싱 활용)                   |

---

## 16. 트랜잭션 경계 및 데이터 정합성

### 트랜잭션 단위

| 작업                                              | 트랜잭션 처리          |
| ------------------------------------------------- | ---------------------- |
| 메시지 저장 (user + assistant)                    | 단일 트랜잭션 (Prisma) |
| Concept upsert + SessionConcept + ConceptRelation | 단일 트랜잭션          |
| 위키 저장 + promptVersion 기록                    | 단일 트랜잭션          |

### 부분 실패 처리

추출 트랜잭션 실패 시:

- `Message.extractionStatus = 'failed'` 기록
- 이미 저장된 메시지는 유지 (채팅 이력은 추출 실패와 무관하게 보존)
- 그래프 데이터 없이 세션 사용 가능 (그래프가 비어있는 상태)

---

## 17. 멱등성, 재시도 및 장애 복구 전략

### 멱등성

- **추출 멱등성:** `Message.extractionStatus = 'done'`인 메시지는 재추출하지 않는다.
- **Concept upsert 멱등성:** `userId + canonicalName` unique 제약으로 중복 생성 방지.
- **ConceptRelation 중복 방지:** `userId + sourceConceptId + targetConceptId + label + sessionId` 복합 unique 제약 고려.

### AI 호출 실패 재시도

| 실패 유형         | 처리 방식                                       |
| ----------------- | ----------------------------------------------- |
| 네트워크 타임아웃 | 클라이언트 재시도 버튼 (PRD 2단계 요구사항)     |
| 추출 AI 호출 실패 | extractionStatus = 'failed' 기록, 나중에 재시도 |
| 위키 생성 실패    | 사용자에게 에러 표시 + 재시도 버튼              |

---

## 18. AI 호출량 및 비용 관리

### 세션당 AI 호출 유형

| 호출                            | 시점                  | 토큰 규모 (추정)           |
| ------------------------------- | --------------------- | -------------------------- |
| 채팅 응답 (streamText)          | 메시지마다            | 대화 이력 누적             |
| 개념·관계 추출 (generateObject) | 메시지 쌍마다         | 메시지 쌍 + 기존 개념 목록 |
| 세션 제목 생성 (generateText)   | 첫 메시지 완료 후 1회 | 소량                       |
| 위키 생성 (generateText)        | 세션 종료 시 1회      | 세션 대화 전체             |
| 개념 병합 판단 (generateText)   | 신규 개념 등장 시     | 소량                       |

### 비용 절감 전략

1. **추출 모델 분리:** 채팅은 고성능 모델, 추출·제목 생성은 저비용 모델 사용 가능하도록 `provider.ts`에 모델 분리 옵션 추가.
2. **기존 개념 목록 전달 최적화:** 전체 목록 대신 최근 세션 관련 개념만 전달.
3. **위키 생성 선택적:** 사용자가 직접 요청할 때만 생성 (자동 생성은 초안 제안 형태).

### 비용 추적

Vercel AI SDK의 `onFinish` 콜백에서 `usage.promptTokens`, `usage.completionTokens`를 DB에 기록한다.

---

## 19. AI 생성 품질 평가 전략

### 평가 항목 및 측정 방식

| 항목             | 평가 방법                                          | 담당                   |
| ---------------- | -------------------------------------------------- | ---------------------- |
| 개념 추출 품질   | 추출된 개념 중 무관/누락 개념 비율                 | 개발자 직접 검토 (MVP) |
| 관계 추출 품질   | 관계 레이블 정확성, 방향 오류                      | 개발자 직접 검토 (MVP) |
| 개념 병합 정확도 | 오병합(다른 개념 통합)·미병합(같은 개념 분리) 비율 | 개발자 직접 검토 (MVP) |
| 위키 생성 품질   | 사용자 편집 비율 (많이 편집 = 낮은 품질)           | 위키 편집률 측정       |

### 품질 추적 인프라

- `Message.extractionModelVersion`: 추출에 사용된 모델 ID 기록
- `Wiki.aiModelVersion`, `Wiki.promptVersion`: 위키 생성 모델·프롬프트 버전 기록
- 프롬프트 변경 시 버전 증가 → 이전·이후 품질 비교 가능

---

## 20. 테스트 전략

### 계층별 전략

| 계층        | 도구                  | 대상                                   |
| ----------- | --------------------- | -------------------------------------- |
| 단위 테스트 | Vitest                | normalize.ts, merge.ts, 개념 병합 로직 |
| 통합 테스트 | Vitest + 실제 Neon DB | API route (인증 mock, DB 실제 연결)    |
| E2E 테스트  | Playwright MCP        | 채팅 → 그래프 갱신 핵심 흐름           |

### AI 호출 테스트 처리

- 단위·통합 테스트에서 `lib/ai/provider.ts`를 vi.mock으로 처리
- E2E에서는 AI 호출을 실제로 하되 고정 시드 메시지 사용
- 추출 품질 평가는 별도 평가 스크립트로 분리 (`scripts/eval/`)

### 테스트 원칙

- DB는 mock 사용 금지 (`.codex/rules/testing.md` 참고)
- 각 테스트는 독립적: beforeEach 생성, afterEach 정리
- AI 추출 로직 테스트: 고정된 AI 응답을 넣어 merge 로직만 검증

---

## 21. 로깅 및 모니터링 전략

### 로깅

- **구조화 로그:** 각 AI 호출 시 `modelId`, `promptVersion`, `tokens`, `latencyMs`, `sessionId` 기록
- **에러 로그:** extractionStatus = 'failed' 발생 시 에러 내용 기록
- MVP 단계에서는 콘솔 로그 + Vercel 로그로 운영

### 모니터링 (MVP 최소 항목)

| 항목                | 방법                                            |
| ------------------- | ----------------------------------------------- |
| AI 호출 비용 추적   | DB에 usage 기록 → 집계 쿼리                     |
| 추출 실패율         | `Message.extractionStatus = 'failed'` 비율 집계 |
| 세션·위키 생성 현황 | DB 집계 (PRD 성공 지표 측정)                    |

---

## 22. 배포 및 인프라 구성 방향

### 확정 인프라

| 구성요소         | 서비스                     | 비고                           |
| ---------------- | -------------------------- | ------------------------------ |
| 프론트엔드 + API | Vercel                     | Next.js 최적화 배포, 무료 티어 |
| 데이터베이스     | Neon (serverless Postgres) | 무료 티어, Prisma 연동         |
| AI Provider      | Anthropic / OpenAI         | env 기반 전환 가능             |

### 추가 인프라 없음

메시지 브로커, 별도 작업 큐, Redis, CDN은 MVP에서 도입하지 않는다.

### 환경 변수

```
DATABASE_URL=          # Neon connection string
AUTH_SECRET=
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
AI_PROVIDER=           # anthropic | openai
AI_MODEL=              # 채팅 모델
AI_EXTRACT_MODEL=      # 추출 모델 (저비용 가능)
ANTHROPIC_API_KEY=
OPENAI_API_KEY=
```

---

## 23. 단계별 기술 구현 계획

### 1단계: 회원 및 인증 관리

- Auth.js v5 Google OAuth 설정
- Prisma schema: User, Account, Session(Auth.js용)
- middleware.ts 인증 가드
- 회원 탈퇴: Cascade delete

### 2단계: 학습 세션 및 AI 채팅

- Prisma schema: LearningSession, Message 추가
- `/api/sessions` CRUD
- `/api/chat` streamText + SSE
- Vercel AI SDK useChat 클라이언트 훅
- 세션 제목 자동 생성 (첫 메시지 완료 후)
- AbortController 중단 처리

### 3단계: 세션 지식 그래프

- Prisma schema: Concept, ConceptAlias, SessionConcept, ConceptRelation 추가
- `lib/ai/extract.ts` 추출 파이프라인
- `lib/graph/merge.ts` 개념 병합 (문자열 정규화 + LLM)
- `/api/sessions/:id/graph` 조회
- ReactFlow 세션 그래프 컴포넌트
- **이 단계에서 ConceptRelation에 sessionId를 포함** → 5단계 전체 그래프 통합 사전 준비

### 4단계: 개인 지식 위키

- Prisma schema: Wiki 추가
- `lib/wiki/generate.ts` AI 위키 생성
- `lib/wiki/merge.ts` 기존 위키 병합 판단
- `/api/wiki/:conceptId` CRUD
- 위키 편집기 UI

### 5단계: 전체 통합 지식 그래프

- 세션 간 Concept 중복 통합 (전체 사용자 Concept 병합 작업)
- `/api/graph` 전체 그래프 조회
- ReactFlow 전체 그래프 컴포넌트 (필터링 UI 포함)
- pgvector 익스텐션 활성화 (필요 시)

---

## 24. 기술적 리스크 및 대응 방안

| 리스크                          | 가능성 | 영향            | 대응 방안                                                        |
| ------------------------------- | ------ | --------------- | ---------------------------------------------------------------- |
| 개념 중복 통합 품질 저하        | 높음   | 중간            | LLM 프롬프트 반복 개선, 사용자 수동 편집 허용                    |
| 세션 대화 길어 컨텍스트 초과    | 중간   | 낮음 (MVP 초기) | 메시지 수 임계값 설정, 경고 UI                                   |
| 전체 그래프 렌더링 성능 저하    | 중간   | 중간 (5단계)    | 클러스터링, 뷰포트 기반 렌더링                                   |
| AI 추출 호출 비용 초과          | 중간   | 중간            | 저비용 추출 모델 분리, 호출 모니터링                             |
| 동음이의어 오병합               | 중간   | 낮음            | 맥락 포함 LLM 판단, 사용자 수정 허용                             |
| Vercel AI SDK Next.js 16 호환성 | 낮음   | 높음            | npm install 후 node_modules/next/dist/docs 확인 (AGENTS.md 필수) |

---

## 25. 기술적 미결정 사항

| 항목                                              | 내용                                             | 결정 필요 시점                       |
| ------------------------------------------------- | ------------------------------------------------ | ------------------------------------ |
| 그래프 갱신 클라이언트 알림 방식                  | polling (단순) vs 추출용 SSE 채널 별도 개설      | 3단계 개발 착수 전                   |
| 추출 단위                                         | 메시지 쌍마다 vs N턴 누적 후 추출                | 3단계 개발 착수 전                   |
| 개념 병합 LLM 호출 최적화                         | 매 추출마다 vs 배치 처리                         | 3단계 완료 후 비용 측정 기반 결정    |
| 위키 편집기 형식                                  | 마크다운 에디터 vs 블록 에디터                   | 4단계 개발 착수 전 (PRD 미결정 항목) |
| 세션·위키 삭제 시 Concept 보존 기준               | 세션 삭제 시 Concept는 유지? 삭제?               | 3단계 개발 착수 전                   |
| 전체 그래프 Concept 중복 통합 시점                | 실시간(추출 시마다) vs 배치(5단계 별도 작업)     | 5단계 착수 전                        |
| AI 추출 모델 분리 여부                            | 채팅과 추출에 같은 모델 사용 vs 저비용 모델 분리 | 2단계 완료 후 비용 측정 기반 결정    |
| `Message.extractionStatus = 'failed'` 자동 재시도 | 수동 재시도만 vs 자동 재시도 큐 도입             | MVP 운영 중 실패율 측정 후 결정      |
