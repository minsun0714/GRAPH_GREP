# ③ 채팅·세션 히스토리 — 프론트엔드 인계

## 구현과 경계

- `git pull origin main --rebase` 실행: 이미 최신. 서버 담당 Claude와 Orca의 `terminal send`로 계약·파일 경계를 확인했다.
- 실제 API가 준비되어 제품 화면은 **항상 실제 API adapter**를 사용한다. 실패 시 mock으로 대체하지 않는다.
- API/DB/인증 서버/공통 DTO/설정은 Claude 담당. 이번 프론트 작업은 `app/api/**`, `lib/**`, `prisma/**`, 의존성 및 루트 설정을 변경하지 않는다.
- 서버의 `lastGenerationId`, 초기 멱등성 예약, 스트림 단절 처리, stale generation 조회 복구 계약을 사용한다. 관련 서버 커밋: `234ba0d`, `d931305`.
- `completed.extractionId`는 현재 `null`. 실제 그래프·위키 UI/추출은 이번 범위에서 만들지 않았다.

### 경로

- `/chat`: 새 대화. 화면 방문만으로 빈 세션을 만들지 않고 첫 질문을 `/api/chat`으로 원자적 접수한다.
- `/chat/[sessionId]`: URL 기준 이력과 생성 상태 복원. 새로고침·직접 진입·뒤로 가기를 지원한다.
- `app/(app)/layout.tsx`: 서버 auth guard. 미로그인은 `/login`으로 이동한다. 클라이언트 상태 경계는 `ChatWorkspace`에 둔다.
- **`app/(app)/page.tsx`는 만들지 않았다.** route group은 URL에 포함되지 않아 기존 `app/page.tsx`의 `/`와 충돌한다. `/`는 기존 비로그인 체험을 유지하며 인증 사용자만 `/chat`으로 이동한다.
- 로그인 성공은 `/chat?handoff=send|restore`. 안전한 내부 `/chat` 경로만 `returnTo`로 허용해 재로그인 후 같은 세션으로 돌아올 수 있다.
- Next.js 설치 문서의 `io()` 지침에 따라 auth 호출 전 요청 시점 경계를 설정했다. 공개 홈·보호 layout·로그인 페이지 모두 Server Component다.

## 주요 동작

- 최근순 목록, 현재 대화 표시, 추가 페이지 로딩, 접을 수 있는 데스크톱 사이드바와 모바일 drawer.
- 세션 제목 변경, native dialog 삭제 확인, 삭제 후 새 대화 이동. 입력 검증, Escape, 포커스 복원.
- 메시지 최신 페이지 조회 및 과거 메시지 추가 로딩. 읽고 있는 위치를 유지하고 최신 답변 이동 버튼 제공.
- 제품 전용 SSE parser: UTF-8/CRLF chunk 경계, heartbeat, 이벤트별 Zod 검증, seq 중복 방지와 누락 감지.
- 스트림 동안 입력과 추가 전송을 막는다. 중단은 cancel API로 확정하고 서버 저장본을 다시 조회한다.
- 연결 단절/재진입은 2초 간격 generation 조회로 복구한다. 종결 후 messages를 다시 읽는다. 소켓 종료를 서버 취소로 취급하지 않는다.
- 접수 여부가 불명확하면 질문·body·UUID를 계정별 sessionStorage에 보관한다. 명시적 ‘접수 상태 확인’은 동일 key/body를 재사용한다. AI 실패 재시도는 새 UUID와 `retryOfGenerationId`로 기존 사용자 질문을 재사용한다.
- 세션 이동은 layout의 controller를 유지하므로 생성 중 다른 대화로 가도 생성이 계속된다. 답변·오류는 원래 세션에만 적용한다.
- 로그인 초안: restore는 입력만 채움. send는 URL과 서버 draft의 의도가 모두 send일 때 `{draftId}`로 접수. sent 초안은 delivery 세션으로 복귀하며 재전송하지 않는다.
- 로그아웃: 기존 Auth.js `signOut()` → 실제 인증 해제 확인 → 계정별 탭 복구 사본 정리 → 전체 페이지 이동으로 인증된 화면 캐시 폐기. 실패하면 입력과 재시도 버튼 유지.

## 변경 파일

### 화면/라우팅

- `app/(app)/layout.tsx`
- `app/(app)/chat/page.tsx`
- `app/(app)/chat/[sessionId]/page.tsx`
- `app/page.tsx`, `app/login/page.tsx`
- `components/chat/ChatWorkspace.tsx`, `ChatInterface.tsx`, `MessageList.tsx`, `MessageBubble.tsx`, `ChatIcon.tsx`
- `components/sessions/SessionSidebar.tsx`
- `components/guest/LoginScreen.tsx`, `GoogleLoginButton.tsx`

### 클라이언트 로직

- `hooks/useChat.ts`, `useSessions.ts`, `useSessionActions.ts`, `useMessageScroll.ts`, `useWorkspaceUI.ts`, `useLogout.ts`, `useGoogleLogin.ts`
- `hooks/chat/contracts.ts`: 공유 DTO에 대한 클라이언트 검증/adapter 인터페이스. Claude가 공유 DTO와 lastGenerationId 연결을 담당했고 이후 포맷 정리만 수행했다.
- `hooks/chat/apiAdapter.ts`, `controller.ts`, `sse.ts`, `storage.ts`

### 테스트

- `components/chat/ChatInterface.spec.ts`
- `components/guest/AuthSession.spec.ts`: 로그인 후 목적지가 `/chat`이 된 계약으로 갱신.
- `hooks/chat/sse.test.ts`, `controller.test.ts`

## 검증

- `npm test`: 8개 파일, **65개 통과**. DB 통합 테스트는 실제 DB, AI는 기존 테스트 mock을 사용한다.
- `npx tsc --noEmit`: 통과.
- `npm run lint`: 오류 0. 서버 소유 `lib/extraction/adapter.ts`의 기존 unused parameter 경고 1개.
- `npm run build`: **통과**. 첫 시도는 sandbox의 Turbopack 포트 바인딩 EPERM; 권한 승인 및 실패 캐시를 `/tmp`로 분리한 뒤 정상 빌드.
- Playwright 개발 모드: 기존 비로그인·로그인 회귀 포함 29개 통과(실제 AI opt-in 1개 제외), 로그아웃 실제 인증 테스트 별도 통과.
- **실제 AI + 실제 API + 실제 DB**: opt-in 테스트 별도 **1개 통과**. 새 대화 → 질문 → 저장된 AI 답변 → 다른 세션 → 뒤로 가기 → 새로고침까지 검증했다. Google 로그인 화면을 자동 조작한 것은 아니며 테스트별 실제 Auth.js DB 세션을 생성해 인증했다.
- 최종 production 모드 회귀 결과는 아래 최종 확인란에 기록한다.
- 데스크톱/390px 모바일 스크린샷 확인. 기존 `.gg-system` 토큰과 Pretendard 연결을 유지한다.
- Impeccable changed-file detector: 지적 사항 없음.

### mock/실제 구분

- `[mock contract]`: 실제 인증 가드를 사용하되 Playwright가 세션/채팅 HTTP 응답을 fixture로 대체. 단절, 취소, replay, 초안 의도 등 재현 가능한 UI 검증이며 실제 AI 성공 증거가 아니다.
- `[mock auth failure]`: 로그아웃 네트워크 실패만 강제로 재현한다.
- `[real API + DB]`, `[real auth]`: HTTP API와 DB, Auth.js 실제 세션으로 검증. 테스트별 사용자/세션 생성 및 정리.
- `[real AI, opt-in]`: HTTP 응답 가로채기 없이 실제 모델 호출. 비용이 발생하므로 기본 suite에서는 skip한다.
- adapter는 교체 가능하지만 제품 경로에는 mock 스위치, mock fallback, 가짜 저장 결과가 없다.

## 실행

```bash
npm run dev
# http://localhost:3000/chat

# dev 서버를 3103에서 실행한 경우
GUEST_TEST_URL=http://localhost:3103 npx playwright test components/chat/ChatInterface.spec.ts components/guest/AuthSession.spec.ts components/guest/GuestExperience.spec.ts --workers=1

# production 로컬 검증: AUTH_URL은 이 프로세스에만 설정
AUTH_URL=http://localhost:3103 npm run start -- --hostname 127.0.0.1 --port 3103

# 실제 AI 한 건을 포함한 별도 검증 (유효한 키와 API 비용 발생 동의 필요)
RUN_LIVE_CHAT=1 npx playwright test components/chat/ChatInterface.spec.ts --grep 'real AI' --workers=1
```

환경변수 이름: 기존 `DATABASE_URL`, `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AI_PROVIDER`, `AI_MODEL`, `AI_EXTRACT_MODEL`, `OPENAI_API_KEY` (또는 선택 provider의 키). production 로컬 인증에는 `AUTH_URL`을 지정한다. 새 프론트 환경변수는 없다. Markdown/코드 강조 의존성은 Claude가 합의 후 추가했다(아래 참조). 테스트 URL 변경 시 `CHAT_TEST_URL`/`GUEST_TEST_URL`을 함께 지정한다.

## 디자인 판단과 남은 범위

- 구성: 최근 대화 → 본문 → 하단 질문 입력. 기존 디자인의 청록 선택색, 넓은 읽기 영역, 얇은 경계, Pretendard를 유지.
- 오류는 입력을 보존하고 같은 자리에서 다음 행동을 제공한다. 근거: [좋은 에러 메시지를 만드는 6가지 원칙](https://toss.tech/article/how-to-write-error-message).
- 키보드 focus/상태 안내/확인 dialog를 컴포넌트에 포함했다. 근거: [토스 디자이너가 제품에만 집중할 수 있는 방법](https://toss.tech/article/toss-design-system).
- 정확한 색·간격·배치는 토스 아티클에 근거 없음: 저장소의 `DESIGN.md`를 계승했다. 기존 폰트는 CDN 연결이며 자체 호스팅 자산 작업은 하지 않았다.
- 그래프·위키는 의도적으로 미연결. OAuth 제공자의 실제 Google 화면 왕복은 인증 workspace의 수동 로그인 검증 범위다.
- 여러 브라우저/탭 동시 요청의 원자성, 서버 크래시 수명 보장은 서버 책임이다. 프론트는 서버의 멱등성과 상태 조회 계약에 의존하며 프로세스 강제 종료 실험은 수행하지 않았다.

## 최종 확인

- production Playwright: **32개 통과, 1개 기본 skip**. skip은 비용 발생 방지를 위한 실제 AI opt-in 테스트이며 별도 실행으로 통과했다.
- 최종 suite에는 로그아웃 성공/실패, 이미 sent인 초안 복귀도 포함한다.
- production 로컬 최초 실행의 `UntrustedHost`는 해당 테스트 프로세스의 `AUTH_URL=http://localhost:3103`로 해소했다. `.env*` 및 인증 구현은 수정하지 않았다.
- 테스트 결과: `/tmp/graphgrep-chat-final-results`. 화면 캡처: `/tmp/graphgrep-chat-desktop.png`, `/tmp/graphgrep-chat-mobile.png`.
- 테스트용 서버는 종료했다. 사용자는 `npm run dev`로 기본 3000 포트에서 실행할 수 있다.
- 프론트 변경은 작업 트리에 남겼으며 별도 커밋하지 않았다.

### Markdown 답변 렌더링
- Claude가 `react-markdown`, `remark-gfm` 의존성 설치 담당.
- `components/chat/MarkdownMessage.tsx` 추가, `MessageBubble.tsx`에서 AI 답변만 Markdown 처리. 질문은 원문 유지.
- 제목, 강조, 목록, 인용, 링크, GFM 표, 코드 블록 지원. 코드/표는 좁은 화면에서 내부 가로 스크롤. 문법 색상 강조는 아래 코드 블록 개선에서 추가했다.
- raw HTML 미허용, 기본 안전 URL 변환 유지, 외부 이미지는 설명만 표시해 자동 요청 방지.
- `ChatInterface.spec.ts` 실제 DB fixture 기반 Markdown 테스트 추가: 데스크톱/390px 모바일, 미완성 코드 펜스, 위험 링크/HTML 차단, 질문 원문 확인. Playwright 1 passed. 추가 유료 AI 호출 없음.
- 변경 대상 ESLint 및 `tsc --noEmit` 통과. 스크린샷 `/tmp/graphgrep-markdown-{desktop,mobile}.png` 확인.

### 코드 블록 개선
- `CodeBlock.tsx`, `useCodeCopy.ts`: 언어 헤더, 복사/성공/실패 피드백, 흰색 본문/헤더와 얇은 경계의 코드 전용 표면, Prism 문법 색상 추가.
- Claude가 prismjs/@types/prismjs 설치. JS/TS/JSX/TSX/Python/JSON/Bash/SQL 및 기본 HTML/CSS 지원. 미지원 언어와 20,000자 초과 블록은 원문 표시.
- React 텍스트 노드로 토큰 렌더링(HTML 삽입 없음), 자동 DOM 강조 비활성화. 스트리밍 중에도 코드 복사 가능.
- 실제 DB Playwright Markdown 테스트에 강조/클립보드 검증 추가, 1 passed. 모바일 스크린샷 확인, 타입 검사/변경 대상 ESLint 통과.

### PR 직전 최종 확인
- `npm test`: 65 passed / 8 files.
- `npm run lint`: 오류 0, 기존 서버 경고 1개 (`lib/extraction/adapter.ts`).
- `npm run build`: 통과.
- localhost:3000 개발 서버에서 채팅/인증/비로그인 Playwright 전체 회귀: **33 passed, 1 skipped** (실제 유료 AI opt-in 제외).
- 흰색 코드 블록 및 클립보드 검증 포함. `git diff --check` 통과.
