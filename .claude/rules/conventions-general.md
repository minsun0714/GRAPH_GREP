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
