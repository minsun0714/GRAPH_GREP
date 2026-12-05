---
paths:
  - "app/api/**"
---

# API 규칙

## 인증

모든 API route는 첫 번째 로직으로 세션 확인을 수행한다.

```ts
const session = await auth()
if (!session?.user?.id) return NextResponse.json({ error: '인증 필요' }, { status: 401 })
```

DB 쿼리는 반드시 `session.user.id`를 조건으로 걸어 본인 데이터만 접근한다. userId 없이 전체 조회하는 쿼리는 작성하지 않는다.

## 에러 처리

try/catch를 반드시 사용하고 상황에 맞는 HTTP status를 반환한다.

- 400 — 잘못된 요청 (Zod 검증 실패, 필수값 누락)
- 401 — 미인증
- 403 — 권한 없음 (다른 유저 리소스 접근 시도)
- 404 — 리소스 없음
- 500 — 서버 에러 (에러 상세는 로그에만, 응답엔 일반 메시지)

## 요청 검증

외부 입력은 Zod로 파싱 후 사용한다. 검증 전 값을 DB나 AI에 그대로 넘기지 않는다.

```ts
const body = RequestSchema.safeParse(await req.json())
if (!body.success) return NextResponse.json({ error: '잘못된 요청' }, { status: 400 })
```

## 응답 형식

성공과 에러 모두 JSON으로 통일한다.

```ts
// 성공
return NextResponse.json({ data: result })

// 에러
return NextResponse.json({ error: '메시지' }, { status: 400 })
```

## DB 접근

`lib/db.ts`의 prisma 클라이언트만 사용한다. route 파일에서 직접 `new PrismaClient()` 하지 않는다.

## AI 호출

`lib/ai/provider.ts`의 `getModel()`을 경유한다. 스트리밍은 Vercel AI SDK의 `streamText()`를 사용하고, 구조화 추출은 `generateObject()`에 Zod 스키마를 넘긴다.
---
paths:
  - "app/**/*.tsx"
  - "components/**/*.tsx"
---

# 컴포넌트 규칙

## Server vs Client 결정 기준

기본은 Server Component다. 아래 중 하나라도 해당하면 `'use client'`를 추가한다.

- `useState`, `useReducer` 등 클라이언트 상태 사용
- `useEffect`, `useRef` 등 DOM/라이프사이클 접근
- 클릭, 입력 등 이벤트 핸들러 직접 연결
- ReactFlow 사용 (반드시 클라이언트)
- Vercel AI SDK의 `useChat` 훅 사용

`'use client'` 경계는 최대한 하위 컴포넌트로 내린다. 레이아웃이나 페이지를 클라이언트로 만들지 않는다.

## 파일 위치

```
components/
├── chat/       # ChatInterface, MessageList, MessageBubble
├── graph/      # KnowledgeGraph, NodeDetailPanel
├── sessions/   # SessionSidebar, SessionItem
└── ui/         # 공통 버튼, 인풋, 모달 등
```

페이지 전용 컴포넌트라도 `app/` 안에 두지 않고 `components/`로 분리한다.

## Props 타입

모든 props는 타입을 명시한다. `any` 사용 금지. 함수 props는 반환 타입까지 적는다.

```ts
type Props = {
  sessionId: string
  onSelect: (id: string) => void
  isLoading?: boolean
}
```

## 스타일링

Tailwind v4 클래스를 사용한다. 인라인 `style` 속성은 동적 계산값(예: 그래프 노드 위치)이 아니면 쓰지 않는다. 다크모드는 `dark:` prefix로 처리한다.

## ReactFlow

`KnowledgeGraph.tsx`에서만 사용한다. 노드와 엣지 타입은 명시적으로 정의해서 넘긴다. `fitView`, zoom, pan은 기본 제공이므로 별도 구현하지 않는다.

```ts
<ReactFlow
  nodes={nodes}
  edges={edges}
  nodeTypes={nodeTypes}
  fitView
/>
```
---
paths:
  - "prisma/**"
  - "lib/db.ts"
  - "app/api/**"
---

# 데이터베이스 규칙

## Prisma 클라이언트

`lib/db.ts`에서 싱글톤으로 관리하는 클라이언트만 사용한다. route나 서비스 파일에서 직접 `new PrismaClient()`를 생성하지 않는다.

```ts
// lib/db.ts
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient }

export const prisma =
  globalForPrisma.prisma ?? new PrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
```

## 쿼리 작성

항상 `session.user.id`를 조건에 포함해 본인 데이터만 조회한다. `findMany` 시 `where: { userId }` 없이 전체 조회하지 않는다.

관계 데이터가 필요할 때는 `include`로 한 번에 가져온다. 루프 안에서 반복 쿼리(N+1)를 작성하지 않는다.

## 마이그레이션

스키마 변경 시 반드시 `npx prisma migrate dev`로 마이그레이션 파일을 생성한다. `prisma db push`는 프로토타입 단계에서만 사용하고 팀 작업 시 사용하지 않는다.

## Cascade Delete

유저 삭제 시 하위 데이터(세션, 메시지, 그래프 노드/엣지)가 모두 삭제되도록 스키마에 `onDelete: Cascade`를 설정한다.

## Raw Query 예외

pgvector 유사도 검색처럼 Prisma ORM으로 표현이 불가능한 경우에만 `prisma.$queryRaw`를 사용한다. 사용 시 해당 쿼리 위에 사유를 주석으로 명시한다.
---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "**/*.spec.ts"
  - "**/*.spec.tsx"
---

# 테스트 규칙

## 테스트 범위

API route는 통합 테스트를 작성한다. 실제 DB에 연결해서 테스트하며, mock DB는 사용하지 않는다. AI 호출은 테스트 환경에서 SDK를 직접 import해 mock 처리할 수 있다.

컴포넌트는 중요한 인터랙션(메시지 전송, 세션 생성, 노드 클릭)에 대해 테스트를 작성한다.

## 파일 위치

테스트 파일은 대상 파일과 같은 디렉토리에 둔다.

```
app/api/sessions/route.ts
app/api/sessions/route.test.ts
```

## 테스트 작성 방식

각 테스트는 독립적으로 실행 가능해야 한다. `beforeEach`에서 테스트용 유저와 세션을 생성하고, `afterEach`에서 정리한다.

```ts
beforeEach(async () => {
  testUser = await prisma.user.create({ data: { ... } })
})

afterEach(async () => {
  await prisma.user.delete({ where: { id: testUser.id } })
})
```

## 인증이 필요한 API 테스트

Auth.js 세션을 mock 처리해서 인증된 요청을 시뮬레이션한다.

```ts
vi.mock('@/lib/auth', () => ({
  auth: vi.fn().mockResolvedValue({ user: { id: testUser.id } })
}))
```

## AI 호출 테스트

`lib/ai/provider.ts`를 mock해서 실제 API 비용이 발생하지 않도록 한다. 그래프 추출 로직은 고정된 AI 응답을 넣어 merge 로직을 검증하는 방식으로 테스트한다.
---
paths:
  - "app/**/*.tsx"
  - "components/**/*.tsx"
---

# 프론트엔드 네이밍 규칙 및 금지 패턴

## 네이밍 규칙

### 파일/디렉토리
- 컴포넌트 파일: PascalCase (`ChatInterface.tsx`, `KnowledgeGraph.tsx`)
- 디렉토리: kebab-case (`node-detail/`, `session-sidebar/`)

### 코드
- 컴포넌트: PascalCase (`SessionSidebar`, `NodeDetailPanel`)
- props 타입: 컴포넌트명 + `Props` suffix (`ChatInterfaceProps`)
- 커스텀 훅: `use` prefix + camelCase (`useSession`, `useGraphNodes`)
- 이벤트 핸들러: `handle` prefix (`handleSubmit`, `handleNodeClick`)

## 금지 패턴

### 익명 default export
```ts
// ❌
export default function() { ... }
export default () => { ... }

// ✅
export default function ChatInterface() { ... }
```

### any 타입
```ts
// ❌
const handler = (e: any) => ...

// ✅
const handler = (e: React.ChangeEvent<HTMLInputElement>) => ...
```

### 불필요한 useEffect
```ts
// ❌ — 파생 상태를 useEffect로 동기화
useEffect(() => {
  setFullName(`${firstName} ${lastName}`)
}, [firstName, lastName])

// ✅ — 렌더 중 직접 계산
const fullName = `${firstName} ${lastName}`
```

### props drilling 3단계 초과
3단계 이상 props를 내려야 하면 Context 또는 상태 끌어올리기를 검토한다.

### 인라인 스타일
```tsx
// ❌
<div style={{ display: 'flex', gap: '8px' }}>

// ✅
<div className="flex gap-2">
```

동적으로 계산된 수치(예: ReactFlow 노드 위치 `style={{ left: x, top: y }}`)는 예외로 허용한다.

### 삼항 연산자 중첩
```tsx
// ❌
const label = isLoading ? 'Loading...' : isError ? 'Error' : data ? data.title : 'Empty'

// ✅ — 조건이 3개 이상이면 early return 또는 변수로 분리
if (isLoading) return 'Loading...'
if (isError) return 'Error'
return data?.title ?? 'Empty'
```

## UI와 비즈니스 로직 분리

컴포넌트는 렌더링만 담당한다. 데이터 페칭, 상태 관리, API 호출 등 비즈니스 로직은 커스텀 훅으로 분리한다.

```tsx
// ❌ — 컴포넌트 안에 로직 혼재
export default function SessionList() {
  const [sessions, setSessions] = useState([])
  useEffect(() => {
    fetch('/api/sessions').then(r => r.json()).then(setSessions)
  }, [])
  return <ul>{sessions.map(s => <li key={s.id}>{s.title}</li>)}</ul>
}

// ✅ — 훅으로 분리
function useSessions() {
  const [sessions, setSessions] = useState([])
  useEffect(() => { ... }, [])
  return { sessions }
}

export default function SessionList() {
  const { sessions } = useSessions()
  return <ul>{sessions.map(s => <li key={s.id}>{s.title}</li>)}</ul>
}
```

커스텀 훅 파일은 `hooks/` 디렉토리에 위치시킨다 (`hooks/useSession.ts`, `hooks/useGraph.ts`).
---
paths:
  - "app/api/**/*.ts"
  - "lib/**/*.ts"
  - "prisma/**"
---

# 백엔드 네이밍 규칙 및 금지 패턴

## 네이밍 규칙

### 파일
- 유틸/서비스: camelCase (`auth.ts`, `db.ts`, `graph-extract.ts`)
- API route: Next.js 규칙 그대로 (`route.ts`)

### 코드
- 함수: camelCase (`getSession`, `extractKeywords`)
- 상수: UPPER_SNAKE_CASE (`MAX_RETRIES`, `DEFAULT_SESSION_TITLE`)
- 타입/인터페이스: PascalCase, `I` prefix 없음 (`Session`, `GraphNode`)
- Zod 스키마: camelCase + `Schema` suffix (`createSessionSchema`)

## 금지 패턴

### any 타입
```ts
// ❌
const data: any = await prisma.session.findMany()

// ✅ — Prisma가 타입 자동 추론
const data = await prisma.session.findMany()
```

### then 체이닝
```ts
// ❌
prisma.session.findMany().then(sessions => ...)

// ✅
const sessions = await prisma.session.findMany()
```

### 환경 변수 단언
```ts
// ❌
const url = process.env.DATABASE_URL!

// ✅ — 앱 시작 시 검증
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
```

### 인증 없는 DB 쿼리
```ts
// ❌ — userId 조건 없는 전체 조회
const sessions = await prisma.session.findMany()

// ✅
const sessions = await prisma.session.findMany({ where: { userId } })
```
---
paths:
  - "**/*.ts"
  - "**/*.tsx"
---

# 일반 코드 규칙

## 함수/메서드 길이

함수 하나가 500줄을 넘으면 반드시 분리한다. 이상적인 길이는 50줄 이내다.
역할이 하나인지 확인하고, 역할이 여러 개면 그 수만큼 함수로 나눈다.

```ts
// ❌ — 하나의 함수에 채팅 저장 + 제목 생성 + 그래프 추출 + DB upsert 혼재
async function handleChat(...) { /* 500줄 */ }

// ✅ — 역할별로 분리
async function saveMessages(...) { ... }
async function generateSessionTitle(...) { ... }
async function extractGraphData(...) { ... }
async function upsertGraph(...) { ... }
```

## SOLID 원칙

### S — 단일 책임 (Single Responsibility)
하나의 함수/클래스/모듈은 하나의 이유로만 변경된다.
`graph-extract.ts`는 추출만, `merge.ts`는 병합만 담당한다.

### O — 개방/폐쇄 (Open/Closed)
새 AI 프로바이더 추가 시 기존 코드를 수정하지 않고 `provider.ts`에 분기만 추가한다.

### L — 리스코프 치환 (Liskov Substitution)
Claude와 OpenAI 모델은 동일한 인터페이스로 교체 가능해야 한다.
`getModel()`이 반환하는 타입은 항상 Vercel AI SDK의 `LanguageModel`이어야 한다.

### I — 인터페이스 분리 (Interface Segregation)
사용하지 않는 메서드가 포함된 인터페이스에 의존하지 않는다.
필요한 필드만 담은 타입을 별도로 정의한다.

### D — 의존성 역전 (Dependency Inversion)
구체 구현이 아닌 추상에 의존한다.
컴포넌트는 fetch URL을 직접 알지 않고, 훅이 제공하는 함수에만 의존한다.
