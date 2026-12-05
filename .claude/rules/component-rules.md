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
