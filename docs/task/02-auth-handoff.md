# 02 인계 — Claude → Codex 연결 계약

> 이 파일은 ② 완료 후 ①이 연결할 때 필요한 내용만 담는다.
> 실제 화면(로그인 페이지·버튼·리디렉트 로직)은 Codex 담당이다.

---

## 환경변수 (`.env.local` 에 설정)

```
# 로컬 DB (docker-compose.yml: postgres:16, user/pass/db 모두 graphgrep)
DATABASE_URL=postgresql://graphgrep:graphgrep@localhost:5432/graphgrep
AUTH_SECRET=<openssl rand -base64 32>  # Auth.js 서명 비밀키
GOOGLE_CLIENT_ID=....apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-...
```

Google Cloud Console 설정:

- 승인된 리다이렉트 URI: `http://localhost:3000/api/auth/callback/google`
- 운영: `https://<도메인>/api/auth/callback/google`

DB 마이그레이션: `npx prisma migrate dev --name init-auth`

---

## Codex에서 사용할 함수·훅

### Google 로그인 버튼 (Server Action 경유)

```tsx
// 로그인 버튼에서 signIn 호출
import { signIn } from 'next-auth/react' // 클라이언트
// or
import { signIn } from '@/lib/auth' // 서버 액션 (Server Component / Server Action)

// 클라이언트 컴포넌트에서:
await signIn('google', {
  callbackUrl: '/learn', // 로그인 완료 후 이동 위치
})

// 서버 액션에서:
await signIn('google', { redirectTo: '/learn' })
```

### 로그아웃

```tsx
import { signOut } from 'next-auth/react' // 클라이언트
import { signOut } from '@/lib/auth' // 서버 액션

await signOut({ callbackUrl: '/' })
```

### 현재 세션 확인 (서버)

```tsx
import { auth } from '@/lib/auth'

const session = await auth()
// session?.user.id    — 사용자 ID (string)
// session?.user.name  — 이름 (string | null)
// session?.user.image — 프로필 이미지 URL (string | null)
// session === null    — 비로그인
```

### 현재 세션 확인 (클라이언트)

```tsx
import { useSession } from 'next-auth/react'

const { data: session, status } = useSession()
// status: 'loading' | 'authenticated' | 'unauthenticated'
```

---

## API 계약

### GET /api/me

인증 필요. 현재 사용자 정보 반환.

```
200 { "data": { "id": "...", "name": "...", "image": "..." } }
401 { "error": "인증 필요", "code": "UNAUTHENTICATED" }
```

### DELETE /api/me

인증 필요. 사용자 및 모든 데이터 삭제 후 쿠키 만료. Origin 헤더 필요.

```
204 (본문 없음)
401 { "error": "인증 필요", "code": "UNAUTHENTICATED" }
```

### POST /api/draft

인증 불필요. 질문 초안을 저장하고 `draft-token` 쿠키를 발급한다.
Origin 헤더 필요.

```
Request: { "question": string (1–10,000자), "intent": "send" | "restore" }
201 { "data": Draft }
400 { "error": "잘못된 요청", "code": "VALIDATION_ERROR" }
```

### GET /api/draft

인증 불필요. 쿠키로 초안 조회.

```
200 { "data": Draft }
404 { "error": "초안 없음", "code": "DRAFT_NOT_FOUND" }
```

### DELETE /api/draft

인증 불필요. 쿠키로 초안 삭제. Origin 헤더 필요. 없어도 204.

```
204 (본문 없음)
```

### Draft 타입

```ts
type Draft = {
  id: string
  question: string
  intent: 'send' | 'restore'
  status: 'pending' | 'sent'
  expiresAt: string // ISO 8601 UTC
  delivery: { sessionId: string; userMessageId: string; generationId: string } | null
}
```

---

## ① adapter 교체 가이드

Codex의 임시 sessionStorage adapter를 서버 초안으로 교체할 때:

1. 질문 전송 버튼 → `POST /api/draft` (intent="send")
2. 헤더 로그인 버튼 → `POST /api/draft` (intent="restore", 질문 있을 때만)
3. `signIn('google', { callbackUrl: '/learn' })`으로 Google 인증 시작
4. 로그인 완료 콜백 후: `GET /api/draft`로 초안 조회
   - `intent === 'send'`: 초안을 표시하고 ③ 채팅 API 연결 대기 (지금은 미연결 표시)
   - `intent === 'restore'`: 입력창에 question 복원, 자동 전송 안 함
5. ① adapter 인터페이스 전달 받으면 세부 연결을 맞춘다

**③ 연결 전 자동 전송을 하지 않는다.** 현재 이 단계에서 채팅 API는 미구현이므로
로그인 완료 후 초안을 복원/표시만 하고 "채팅 연결 준비 중" 상태를 보여준다.

---

## 완료 파일

| 파일                                  | 역할                                                         |
| ------------------------------------- | ------------------------------------------------------------ |
| `lib/auth.ts`                         | Auth.js Google 설정, `auth/handlers/signIn/signOut` 내보내기 |
| `lib/draft-token.ts`                  | draft-token 생성·해시 유틸                                   |
| `lib/db.ts`                           | Prisma 싱글톤 (기존)                                         |
| `prisma/schema.prisma`                | User/Account/Session/VerificationToken/Draft 모델            |
| `app/api/auth/[...nextauth]/route.ts` | Auth.js OAuth 핸들러                                         |
| `app/api/me/route.ts`                 | GET(사용자 조회), DELETE(탈퇴)                               |
| `app/api/draft/route.ts`              | POST/GET/DELETE 초안 관리                                    |
| `proxy.ts`                            | Next.js 16 프록시 — 미인증 페이지 보호                       |

## 남은 작업 (미구현)

- ① adapter 실제 인터페이스 수신 후 연결 확인
- ③ 채팅 API 연결 후 `intent=send` 초안 전송 흐름 완성
- 운영 환경 rate limiting (POST /api/draft)
- 인증 만료·세션 갱신 처리
- `npx prisma migrate dev` 실행 필요 (DB 연결 필요)
