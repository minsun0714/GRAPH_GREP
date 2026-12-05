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
