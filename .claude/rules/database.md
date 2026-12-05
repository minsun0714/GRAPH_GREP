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
