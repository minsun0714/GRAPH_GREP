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
