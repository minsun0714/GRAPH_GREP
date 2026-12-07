---
paths:
  - 'app/api/**'
---

# API 규칙

## 인증

모든 API route는 첫 번째 로직으로 세션 확인을 수행한다.

**의도적인 공개 예외** (Auth.js 세션 없이 접근 허용):

- `app/api/auth/[...nextauth]` — Auth.js가 직접 관리하는 OAuth 콜백. Auth.js 내부 검증을 따른다.
- `app/api/cron/cleanup-drafts` — 사용자 세션 대신 `CRON_SECRET` Bearer 인증을 먼저 검증하는 운영 정리 경로. 인증된 작업만 만료된 초안·요청 카운터를 사용자 구분 없이 정리한다.
- `app/api/draft` — 로그인 전 질문 초안 보존용. Auth.js 세션 대신 서버 발급 `draft-token` HttpOnly 쿠키로 소유권을 검증한다. draftId 단독으로는 접근할 수 없다. 사용자에게 귀속(userId 설정)된 뒤에도 쿠키 소유권 검증이 먼저 적용되며, 귀속 후 조회는 같은 쿠키를 가진 요청만 허용한다.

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

**예외 — 204 No Content**: API_SPEC이 명시한 DELETE 성공(`DELETE /api/me`, `DELETE /api/draft`, `DELETE /api/sessions/:id` 등)은 본문 없이 204를 반환한다. 이 경우 `new Response(null, { status: 204 })`를 사용하고, 에러는 여전히 JSON으로 반환한다.

## DB 접근

`lib/db.ts`의 prisma 클라이언트만 사용한다. route 파일에서 직접 `new PrismaClient()` 하지 않는다.

## AI 호출

`lib/ai/provider.ts`의 `getModel()`을 경유한다. 스트리밍은 Vercel AI SDK의 `streamText()`를 사용하고, 구조화 추출은 `generateObject()`에 Zod 스키마를 넘긴다.
