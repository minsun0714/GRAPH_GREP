# 02 인계 — Claude → Codex 연결 계약

> Claude(②) 완료 후 Codex(①)가 연결할 때 필요한 내용만 담는다.
> 화면·클라이언트 로직은 Codex 담당이며 이 파일에서 구현하지 않는다.

---

## 환경변수 (`.env.local`)

```
# 로컬 DB (docker-compose.yml: postgres:16, user/pass/db 모두 graphgrep)
DATABASE_URL=postgresql://graphgrep:graphgrep@localhost:5432/graphgrep

# Auth.js 서명 비밀키 (openssl rand -base64 32)
AUTH_SECRET=

# Google OAuth (Google Cloud Console에서 발급)
GOOGLE_CLIENT_ID=....apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-...
```

Google Cloud Console 설정:

- 승인된 JavaScript 원본: `http://localhost:3000`
- 승인된 리디렉션 URI: `http://localhost:3000/api/auth/callback/google`

DB 초기화: `npx prisma migrate dev`

---

## API 계약

### GET /api/me

인증 필요. `draft-token` 불필요.

```
200  { "data": { "id": string, "name": string|null, "image": string|null } }
401  { "error": "인증 필요", "code": "UNAUTHENTICATED" }
500  { "error": "서버 오류", "code": "INTERNAL_ERROR" }
```

### DELETE /api/me

인증 필요. Origin 헤더 필요. 사용자 및 귀속 데이터 삭제 후 쿠키 만료.

```
204  (본문 없음)
400  { "error": "잘못된 요청", "code": "VALIDATION_ERROR" }   — Origin 불일치
401  { "error": "인증 필요", "code": "UNAUTHENTICATED" }
500  { "error": "서버 오류", "code": "INTERNAL_ERROR" }
```

### POST /api/draft

인증 불필요. Origin 헤더 필요. 기존 pending 초안이 있으면 원자적으로 교체.

```
Request: { "question": string (1–10,000자, 공백 trim), "intent": "send" | "restore" }
201  { "data": Draft }   + Set-Cookie: draft-token (HttpOnly, SameSite=Lax)
400  { "error": "잘못된 요청", "code": "VALIDATION_ERROR" }
500  { "error": "서버 오류", "code": "INTERNAL_ERROR" }
```

> **후속 구현 완료** — Postgres 기반 요청 제한. 운영 마이그레이션·설정은 [09-draft-rate-limit.md](09-draft-rate-limit.md) 참고.

### GET /api/draft

인증 불필요. 쿠키 필요.

```
200  { "data": Draft }
404  { "error": "초안 없음", "code": "DRAFT_NOT_FOUND" }   — 쿠키 없음·불일치·만료
500  { "error": "서버 오류", "code": "INTERNAL_ERROR" }
```

### DELETE /api/draft

인증 불필요. Origin 헤더 필요. 쿠키 없어도 204.

```
204  (본문 없음)
400  { "error": "잘못된 요청", "code": "VALIDATION_ERROR" }   — Origin 불일치
500  { "error": "서버 오류", "code": "INTERNAL_ERROR" }
```

### Draft 타입

```ts
type Draft = {
  id: string
  question: string
  intent: 'send' | 'restore'
  status: 'pending' | 'sent'
  expiresAt: string // ISO 8601 UTC
  delivery: {
    sessionId: string
    userMessageId: string
    generationId: string
  } | null
}
```

만료 정책:

- `pending` 초안: 생성 후 24시간
- `sent` 초안: ③ 채팅 접수 후 1시간 (채팅 API에서 처리)
- `userId = null` 익명 초안: 만료 시 GET/POST 시점에 서버가 정리. 별도 배치 작업 없음.

---

## Codex adapter 연결 계약

### GuestDraft (Codex 현재 구현)

```ts
type GuestDraft = {
  exampleOpen: boolean
  question: string
  intent: 'send' | 'restore'
  selectedId: string | null
  readingWiki: boolean
  panel: 'conversation' | 'graph'
  scrollTop: number
}

interface DraftAdapter {
  save(draft: GuestDraft): void | Promise<void>
  read(): GuestDraft | null | Promise<GuestDraft | null>
}
```

### 분리 원칙

| 필드                                                             | 저장 위치                       |
| ---------------------------------------------------------------- | ------------------------------- |
| `question`, `intent`                                             | **서버 초안** (POST /api/draft) |
| `exampleOpen`, `selectedId`, `readingWiki`, `panel`, `scrollTop` | **sessionStorage** 유지         |

### 연결 흐름

#### 질문 전송 로그인 (intent = "send")

```
1. 질문 입력 후 전송 버튼 → POST /api/draft { question, intent: "send" }
2. signIn('google', { callbackUrl: '/' })   ← /learn은 미구현, '/'로 임시 사용
3. OAuth 완료 후: GET /api/draft
4. intent === "send" → 입력창에 question 복원 + "채팅 미연결" 상태 표시
   ⚠ ③ 채팅 API 연결 전 자동 전송 금지
```

#### 헤더 로그인 (intent = "restore")

```
1. 헤더 로그인 버튼 클릭
   - question 비어있음 → POST /api/draft 생략, 직접 signIn
   - question 있음     → POST /api/draft { question, intent: "restore" }
                         → signIn('google', { callbackUrl: '/' })
2. OAuth 완료 후: GET /api/draft
   - 404 (쿠키 없음·만료) → 그냥 진행 (복원 대상 없음)
   - 200 → intent === "restore": 입력창에 question 복원, 자동 전송 안 함
```

#### 헤더 로그인 시 과거 서버 초안 처리

- GET /api/draft가 200을 반환하면(쿠키가 살아있으면) 해당 초안의 `intent`와 무관하게 `question`만 입력창에 복원한다.
- 로그인 의도와 초안 `intent`가 다를 수 있지만(예: 과거 `send` 초안이 남은 채 헤더 로그인), 화면은 복원만 하고 전송하지 않는다.
- 사용자가 명시적으로 전송해야 ③ 채팅 API를 호출한다.

#### OAuth 취소·실패

- Google 화면에서 "취소" → Auth.js가 `/login?error=OAuthCallback` 형태로 돌아옴
- 서버 초안은 쿠키에 그대로 남아있음 → 재시도 시 GET /api/draft로 복원 가능
- 클라이언트는 `?error=` 파라미터를 감지해 "다시 시도" UI를 표시

#### 초안 만료 처리

- 로그인 완료 후 GET /api/draft → 404 → 입력창 비워두거나 sessionStorage에서 질문 복원 시도
- 24시간 초과는 드문 케이스. 복원 실패를 오류로 처리하지 않음

### Auth.js 헬퍼

```tsx
// 클라이언트 컴포넌트
import { signIn, signOut } from 'next-auth/react'

await signIn('google', { callbackUrl: '/' })
await signOut({ callbackUrl: '/' })

// 서버 컴포넌트 / Server Action
import { auth } from '@/lib/auth'
const session = await auth()
// session?.user.id | session?.user.name | session?.user.image
```

---

## 완료 파일 목록

| 파일                                                        | 역할                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------- |
| `lib/auth.ts`                                               | Auth.js Google provider, `auth/handlers/signIn/signOut` |
| `lib/draft-token.ts`                                        | draft-token 생성·해시 (SHA-256)                         |
| `prisma/schema.prisma`                                      | User/Account/Session/VerificationToken/Draft            |
| `prisma/migrations/20261205121911_init_auth/`               | 초기 마이그레이션                                       |
| `prisma/migrations/20261205123753_draft_cascade_on_delete/` | Draft onDelete Cascade                                  |
| `app/api/auth/[...nextauth]/route.ts`                       | Google OAuth 핸들러                                     |
| `app/api/me/route.ts`                                       | GET(사용자 조회), DELETE(탈퇴)                          |
| `app/api/draft/route.ts`                                    | POST/GET/DELETE 초안 관리                               |
| `app/api/draft/route.test.ts`                               | draft API 통합 테스트                                   |
| `app/api/me/route.test.ts`                                  | me API 통합 테스트                                      |
| `proxy.ts`                                                  | 미인증 페이지 보호                                      |

---

## Codex 남은 연결 작업

- [ ] sessionStorage adapter의 `save()/read()`를 위 흐름으로 교체
- [ ] 헤더 로그인 시 `question` 비어있으면 POST /api/draft 생략 처리
- [ ] OAuth 완료 콜백 화면(`/`)에서 GET /api/draft 호출 후 분기
- [ ] `/learn` 페이지 미구현 → `callbackUrl: '/'` 임시 사용, ③ 이후 교체
- [ ] "채팅 미연결" 상태 UI (③ 연결 전 `intent=send` 초안 표시)
- [ ] `?error=OAuthCallback` 파라미터 처리 (재시도 UI)
- [ ] 실제 Google OAuth end-to-end 검증 (로컬 `.env.local` 필요)

---

## 미구현 항목

- rate limiting (`POST /api/draft`) — 후속 09 작업에서 구현. 운영 적용 조건은 해당 문서 참고.
- ③ 채팅 API 연결 후 `intent=send` 자동 전송
- 인증 만료·세션 갱신 처리
- 실제 Google OAuth 검증 (로컬 환경에서 별도 수행 필요)
