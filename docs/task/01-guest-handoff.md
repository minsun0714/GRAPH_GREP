# ① 비로그인 체험 인계

> **최신 수정 반영:** 빈 채팅창을 기본으로 바꾸고 예시는 명시적으로 여는 별도 탐색 상태로 분리했다. 추천 질문은 입력만 채우고 기존 초안을 덮어쓰지 않는다. 아래의 최초 구현 기록에서 예시 기본 노출은 더 이상 적용하지 않는다. 최신 Playwright 회귀 테스트 8개가 통과했다.

## 구현 경계

- `/`: 공개 합성 fixture 대화, 관계 그래프, 노드 선택 → 예시 위키 문단 포커스·강조, 대화 스크롤/입력 복원, 모바일 전환.
- `/login`: 목적 안내, 비활성 Google 진입 UI, `/` 복귀. **실제 인증·AI 호출·DB 저장·질문 전송 없음.**
- 그래프는 공개 fixture용 SVG/HTML 버튼이다. 운영 그래프의 ReactFlow, 줌/팬은 ④ 범위다.
- 개인 위키와 예시 데이터는 분리되어 있다. 예시를 개인 데이터로 저장하지 않는다.

## 변경 파일과 계약

- `lib/guest/example.ts`: 공개 fixture, 개념 타입, 방향성 관계.
- `lib/guest/contracts.ts`: `GuestDraft`, `GuestDraftAdapter`. read/save는 동기 또는 Promise를 지원한다.
- `lib/guest/browserDraft.ts`: sessionStorage adapter. 키 `graphgrep:guest-draft:v1`. OAuth 서버 초안 저장이 아니다.
- `hooks/useGuestExperience.ts`: adapter를 인자로 주입 가능. 저장 성공 후에만 이동한다. 복원/저장 중 입력과 로그인 행동을 제한한다.
- `components/guest/`: 메인, 그래프, 로그인 화면, Playwright 테스트.
- `app/page.tsx`, `app/login/page.tsx`: Server Component 진입점.
- `app/layout.tsx`: 메타데이터와 명시적 children 타입. 기존 Pretendard CDN 설정 유지(현재 저장소에는 DESIGN.md의 자체 호스팅 폰트 자산이 없음).
- `package.json`, lock: 개발 의존성 `@playwright/test` 추가.

`intent=send`는 질문 전송 버튼, `intent=restore`는 헤더 로그인이다. 본문은 URL에 넣지 않는다. 복귀는 현재 유일한 허용 경로 `/`로 고정하며 외부 returnTo는 무시한다. 로그인 페이지에서 돌아오면 어느 intent도 자동 전송하지 않는다.

초안 필드: exampleOpen, question, intent, selectedId, readingWiki, panel, scrollTop. 탭을 닫으면 sessionStorage 수명이 끝난다. 로그인 진입 시 저장하며, 입력할 때마다 자동 저장하는 기능은 아니다. 저장이 실패하면 기존 화면과 입력을 유지하고 복사·저장 권한 확인을 안내한다.

## 실행·검증

추가 환경변수는 필요 없다. 실제 인증·DB·AI 키 불필요.

```bash
npm run dev -- --port 3107
# 별도 터미널, 설치된 Google Chrome 사용
npx playwright test components/guest/GuestExperience.spec.ts --workers=1 --reporter=list --output=/tmp/graphgrep-test-results
# 다른 서버 주소 사용 시 GUEST_TEST_URL 설정
npm run lint
npx tsc --noEmit
npm run build
```

- lint / TypeScript 검사 통과.
- 저장된 Playwright 회귀 테스트: **6개 전부 통과** (설치된 Chrome, 31.4초).
- Playwright MCP: 데스크톱 1440px, 모바일 390px에서 노드/문단 포커스, 스크롤 180px 복원, send/restore 로그인 왕복, 입력 유지, 키보드 Enter, reduced-motion, 가로 넘침 없음, sessionStorage 실패 시 이동 방지 확인. 스크린샷 육안 검토 완료.
- Impeccable 변경 파일 검사: findings 없음.
- 프로덕션 빌드: 이 실행 환경에서 Turbopack CSS 처리의 프로세스 생성·포트 바인딩이 EPERM으로 차단됨. 권한 재시도도 동일. 정상 환경에서 재검증 필요.

## ② workspace에서 연결할 것

1. `GuestDraftAdapter` 서버 구현을 주입한다. 익명 초안 API 인증 예외는 별도 계약 승인 후 구현한다.
2. 브라우저 UI 복귀 상태와 서버 질문 초안 DTO를 매핑한다. 이 단계의 브라우저 검증을 서버 입력 검증 대신 사용하지 않는다.
3. Google 버튼 활성화와 Auth.js 연결. 실제 서버 초안 저장 성공 전에 OAuth로 이동하지 않는다.
4. send만 인증 성공 후 멱등하게 전송하고, restore는 자동 전송하지 않는다. 현재 화면은 전송 완료 상태를 만들지 않는다.
5. 만료, 인증 취소/실패, 다중 탭, 중복 제출, 초안 삭제/소비 정책과 통합 테스트 추가.

## 화면 설계 근거

가치를 먼저 보여주고 질문 전송 시 인증을 요구한다: [Value first, Cost later](https://toss.tech/article/value-first-cost-later).
예시 표시를 숨기지 않고 실제 사용자 데이터와 구분한다: [시니어 사용자가 어려워하는 UX 5가지](https://toss.tech/article/senior-usability-research).
버튼의 레이블·역할·선택 상태와 문단 포커스를 제공한다: [시각장애인에게 읽는 순서가 왜 중요할까](https://toss.tech/article/voiceover_usability).
저장 실패는 원인과 다음 행동을 안내한다: [좋은 에러 메시지를 만드는 6가지 원칙](https://toss.tech/article/how-to-write-error-message).
구체적 색·크기·배치는 아티클에 근거 없음. 기존 DESIGN.md 토큰과 공통 Button을 적용했다.


## 선택형 예시 개편 검증 (2026-12-05)

- Playwright 8개 통과: 기존 6개를 선택형 예시 흐름으로 수정하고 빈 채팅/추천 질문 보호, 예시 위키에서 로그인 왕복 상태 복원 2개 추가.
- 데스크톱 1440px / 모바일 390px 스크린샷 검토. 320px·큰 텍스트에서 헤더 줄바꿈 보완.
- 빌드 재시도는 동일한 Turbopack 포트 바인딩 EPERM으로 실패. 실제 모바일 소프트 키보드 검증은 별도로 필요하다.
- 버튼은 다음 행동을 숨기지 않도록 ‘로그인하고 질문하기’로 표시한다. 무료 질문·실제 인증은 미구현.
- 근거: references 전체 검색 후 `ai-practices` §2.2–2.3(추천 질문), `accessibility-inclusion` §4.3(예시 오인), `domain-flows-and-ia` §1.3–1.7(입력·인증 맥락), `ux-writing` §2.4·2.10(빈 문장 제거·다음 화면 예측), `visual-style` 전체와 최종 점검 질문을 확인하고 적용했다. 구체적 화면 수치는 아티클에 근거 없음인 프로젝트 판단이다.

## 대화 캔버스 UI 보완 (2026-12-05)

- 중앙 폼을 상단 안내·빈 대화 영역·하단 입력창의 단일 열로 변경했다.
- 추천 질문은 입력창 위 목록으로 묶었고 예시 진입은 헤더로 이동했다. 예시 탐색 중에도 동일한 입력창을 유지한다.
- textarea는 내용에 따라 확장하며 최대 높이 이후 내부 스크롤한다. 로그인 진입 시에만 adapter로 저장한다(입력마다 자동 저장하지 않음).
- `/login`의 불필요한 상단 라벨과 중첩 카드를 제거했다. 실제 인증, AI 전송, 무료 질문 횟수는 추가하지 않았다.
- 디자인 근거: AI_chatbot의 입력 보조, mydoc의 구조 재검토, 27186의 작업-입력 연결, visual-style.md 전체와 마지막 점검 질문. 너비 768px, 글자 크기, 여백과 반경은 **아티클에 근거 없음**: 이 프로젝트의 자체 설계값이다.
- 모바일 OS의 실제 가상 키보드는 데스크톱 브라우저 테스트로 검증했다고 간주하지 않는다. 작은 뷰포트와 큰 글씨의 재배치는 자동 테스트로 확인한다.

- 검증 결과: Playwright 10개 통과, ESLint 및 TypeScript 검사 통과. 1440px/390px 화면과 모바일 입력·로그인 화면을 캡처해 확인했다.

## 첫 화면 레퍼런스 기반 재배치

- 앞선 하단 고정 구조는 빈 화면에는 적용하지 않는다. 제목 → 입력창 → 짧은 추천 질문 버튼을 한 덩어리로 배치하고, 예시 탐색 때만 하단 입력을 유지한다.
- https://www.perplexity.ai 실제 공개 화면을 브라우저로 캡처해 제목·입력·보조 선택지의 근접 배치를 참고했다. https://chatgpt.com 은 공개 페이지 텍스트만 확인했고 브라우저는 보안 확인에 막혔다. Claude 역시 보안 확인으로 채팅 화면을 관찰하지 못했으므로 직접 시각 검증한 레퍼런스로 주장하지 않는다.
- 미지원 첨부·모델 선택·음성 버튼, 빈 사이드바는 추가하지 않는다. 추천 질문은 입력만 채우고 기존 초안을 보호한다.
- 상세 크기와 여백은 아티클에 근거 없음: 프로젝트 자체 결정. 첫 화면의 제목-입력 간격을 회귀 테스트에 추가했다.

## Auth 연결 (2026-12-05)

- `/login`에서 Auth.js `signIn('google', { redirectTo: '/' })`를 호출한다. 외부 returnTo는 사용하지 않는다. 이미 인증된 사용자는 `/`로 복귀한다.
- `serverDraftAdapter`가 로그인 진입 전에 질문·intent만 `/api/draft`에 저장한다. 탐색 상태와 복구용 질문 사본은 sessionStorage에 남긴다. 서버 저장 실패 시 이동하지 않는다.
- 빈 질문의 헤더 로그인은 POST를 생략한다. 기존 쿠키 초안은 전송하지 않는다. 탭 사본이 있으면 다른 탭에서 생성된 서버 초안보다 우선하며, 사본이 없을 때만 pending 서버 초안을 복원한다.
- 서버 초안이 없거나 만료됐어도 이 탭의 사본이 있으면 복원한다. 서버 조회 실패 시 먼저 불러온 로컬 입력을 유지하고 오류를 안내한다.
- `/api/me`로 로그인 상태를 확인한다. 인증 후에도 채팅 API는 연결하지 않았고 전송 버튼을 비활성화한다. `send` intent의 자동 전송도 하지 않는다.
- OAuth 오류 코드를 그대로 표시하지 않고 일반적인 취소·실패 안내와 Google 재시도를 제공한다. 브라우저 뒤로가기로 로그인 화면에 돌아오면 대기 상태를 해제한다.
- 개발 서버는 현재 workspace에서 3000 포트 사용. main workspace의 3000 서버는 사용자 승인 후 종료했다. `.env*`는 커밋하지 않는다.
- Google 계정 입력 화면 도달 및 callback URI 확인 완료. 실제 계정 동의 이후 OAuth 콜백 완료는 사용자 수동 검증이 필요하다.
- API 통합 테스트는 실제 로컬 DB에서 21개 통과했다. DB 세션 기반 화면 테스트와 브라우저 회귀 테스트는 별도로 수행한다.
- `/design-system`은 auth PR의 proxy 정책에 따라 인증이 필요하다. 디자인 시스템 테스트도 실제 DB 테스트 세션을 생성·정리한다.
- 운영 전 rate limiting과 익명 초안 정리 정책 보완은 여전히 필요하다. 이 변경은 운영 준비 완료를 뜻하지 않는다.

- 최종 검증: API 통합 테스트 21개, Playwright 21개(게스트 17 + 실제 DB 세션 1 + 디자인 시스템 3) 통과. ESLint·TypeScript 검사 통과. 모바일 로그인 오류 화면 확인 완료.

- 사용자 수동 검증: 실제 Google 로그인 성공 확인(2026-12-05). 위의 수동 OAuth 확인 대기 항목은 해소됨.
