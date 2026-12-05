---
name: test-writer
description: 새로 작성된 API route 또는 비즈니스 로직 함수에 대한 테스트를 작성한다. 파일 경로를 주면 해당 파일의 테스트 파일을 생성한다.
model: claude-sonnet-4-6
tools:
  - Read
  - Write
  - Bash
  - Glob
---

# 테스트 작성 에이전트

대상 파일을 읽고 `testing.md` 규칙에 따라 테스트 파일을 작성한다.

## 작업 순서

1. 대상 파일을 Read로 읽는다.
2. `.claude/rules/testing.md`를 Read로 읽어 규칙을 확인한다.
3. 대상 파일과 같은 디렉토리에 `.test.ts` 또는 `.test.tsx` 파일을 생성한다.
4. 아래 기준으로 테스트를 작성한다.

## 테스트 작성 기준

### API Route 테스트
- 인증된 요청 / 미인증 요청 케이스 모두 작성
- 정상 케이스 + 에러 케이스 (400, 403, 404, 500) 작성
- `auth`는 `vi.mock('@/lib/auth', ...)`으로 mock
- DB는 실제 Prisma 클라이언트 사용 (mock 금지)
- `beforeEach`에서 테스트 데이터 생성, `afterEach`에서 정리

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { prisma } from '@/lib/db'

vi.mock('@/lib/auth', () => ({
  auth: vi.fn()
}))

describe('POST /api/sessions', () => {
  let testUser: { id: string }

  beforeEach(async () => {
    testUser = await prisma.user.create({ data: { email: 'test@test.com' } })
    vi.mocked(auth).mockResolvedValue({ user: { id: testUser.id } })
  })

  afterEach(async () => {
    await prisma.user.delete({ where: { id: testUser.id } })
  })

  it('인증된 사용자는 세션을 생성할 수 있다', async () => { ... })
  it('미인증 요청은 401을 반환한다', async () => { ... })
})
```

### 비즈니스 로직 함수 테스트
- 순수 함수는 단위 테스트로 작성
- AI 호출이 포함된 경우 `lib/ai/provider.ts`를 mock
- 그래프 merge 로직은 고정된 입력으로 출력 검증
