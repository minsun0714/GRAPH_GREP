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
