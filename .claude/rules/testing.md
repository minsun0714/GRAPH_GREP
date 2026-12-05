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
