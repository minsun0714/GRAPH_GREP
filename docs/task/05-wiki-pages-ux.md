# 위키 독립 페이지 · 전체 그래프 전체 화면 인계

## 적용한 사용자 결정

사용자가 기존 위키 분할 화면의 문제를 해결하도록 승인했고, 추가로 **전체 그래프를 채팅 사이드바 없는 독립 전체 화면**으로 바꾸는 안을 선택했다. 이전 작업 문서의 ‘데스크톱에서 그래프 옆 위키 읽기’ 설명보다 이 결정을 우선한다.

| 이전 문제                                                                 | 적용한 해결                                                                                                            |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 위키를 열면 그래프 캔버스가 좁아져 선택 노드가 잘림                       | 위키는 별도 경로에서 읽는다. 그래프와 reader를 나란히 배치하지 않는다.                                                 |
| 내용만 바뀌고 주소·상위 제목은 그대로라 현재 위치가 모호함                | `/wiki`, `/wiki/[conceptId]` Server 페이지와 명시적인 내 위키 탐색 상태를 추가했다.                                    |
| 목록·검색·삭제가 대화의 부가 패널에 숨어 있음                             | `/wiki`에서 독립적으로 관리한다. 검색어는 URL `q`로 복원한다.                                                          |
| 브라우저 뒤로가기·새로고침·직접 링크가 내부 패널 상태와 어긋남            | Next router로 문서/목록/출처 미리보기 이동. `sessionId`, `from`, `sourceSessionId`, `messageId`로 컨텍스트를 표현한다. |
| 위키 보완을 위해 다시 다른 그래프로 이동하라고 안내함                     | reader의 ‘다른 출처로 읽기 · 내용 보완’에서 출처를 선택한다. 문단 선택은 서버에 맡기며 선택 자체로 보완하지 않는다.    |
| 로그인 만료 후 엉뚱한 대화 화면으로 돌아감                                | 안전한 로컬 복귀 경로 allowlist를 로그인 및 proxy에 적용해 위키/그래프로 복귀한다. 외부 URL·임의 경로는 거절한다.      |
| 전체 그래프가 특정 대화의 부속 화면처럼 보이고 사이드바가 캔버스를 차지함 | `/graph`는 `GlobalGraphShell`로 전체 폭을 사용한다. 상단에는 ‘대화로’와 ‘내 위키’ 링크만 둔다.                         |

## 동작 계약

- 위키 있는 노드: 즉시 `/wiki/:conceptId`로 이동하고 서버가 반환한 문단을 강조·포커스한다. 전체 그래프 기본 선택에는 sessionId가 없다. 명시적으로 출처를 고른 경우에만 sessionId를 전달한다.
- 위키 없는 세션 노드: 설명·위키 만들기·개념 관리를 제공한다. 생성 버튼 한 번으로 작업을 요청하고 reader로 이동한다. 개념 수정/삭제 중 뒤늦게 위키로 이동하지 않는다.
- 위키 없는 전체 그래프 노드: 설명과 출처를 표시하고, 출처별 생성 진입을 제공한다. 출처가 없는 개념/관계도 표시한다.
- 문서의 출처 대화를 바꾸면 서버가 해당 문단을 다시 고른다. 보완은 별도의 명시적 버튼으로만 요청한다. 본문 편집은 추가하지 않았다.
- 원본 대화는 문서 안의 미리보기로 연다. URL에 미리보기 상태를 남겨 브라우저 뒤로/앞으로 이동할 수 있고, 닫으면 읽던 위치·출처 버튼 focus를 복원한다.
- 그래프의 검색·선택·배치·카메라, 대화의 미전송 질문·스크롤을 복원한다. 사용자별 QueryClient와 기존 초안 보관을 재사용한다. 브라우저 전체 새로고침 뒤 그래프 카메라까지 영구 저장한다는 계약은 추가하지 않았다.
- Next의 캐시된 route Activity가 ReactFlow 효과를 재연결할 때 원래 defaultViewport로 초기화되는 현상을 보완했다. 최초 활성화/재활성화 때만 SDK `setViewport`로 저장 시점을 복원하고, 데이터 갱신마다 시점을 덮어쓰지 않는다.
- authenticated layout의 작업 monitor가 reader를 떠난 뒤에도 진행 중 WikiJob을 관찰한다. 완료 시 위키·목록·세션/전체 그래프 query를 invalidate한다. 같은 job query를 공유하므로 중복 생성하지 않는다.
- 생성 요청의 idempotency key와 접수된 작업 복구 정보를 탭 저장소에 보관한다. 사용자별 job registry로 새로고침 후 추적을 재개하고 로그아웃 때 제거한다. 페이지 이동/새로고침은 새로운 생성 요청이 아니다.
- API·Prisma·AI 구현, target resolver, 검색의 induced-subgraph 계약, 삭제 데이터 보존 정책은 이번 UX 변경에서 바꾸지 않았다. 앞선 통합 작업의 서버 변경은 작업 트리에 그대로 보존했다.

## 주요 변경 파일

- 경로: `app/(app)/wiki/page.tsx`, `app/(app)/wiki/[conceptId]/page.tsx`.
- 독립 화면: `components/wiki/WikiIndex.tsx`, `WikiDocument.tsx`; `components/graph/GlobalGraphShell.tsx`, `GlobalGraphWorkspace.tsx`; `components/chat/ChatWorkspace.tsx`.
- reader/list: `components/wiki/WikiReader.tsx`, `WikiList.tsx`, `WikiCreateAction.tsx`.
- 탐색: `hooks/useWikiNavigation.ts`, `useWikiContext.ts`, `useWikiSourceNavigation.ts`, `useWikiAnchor.ts`, `hooks/wiki/navigation.ts`.
- 복원/작업: `hooks/useGlobalGraph.ts`, `useGraphPresentation.ts`, `useMessageScroll.ts`, `useWikiReader.ts`, `useWikiJobMonitor.ts`, `useWikiCreateAction.ts`, `useWikiList.ts`, `useLogout.ts`; `components/chat/MessageList.tsx`, `ChatInterface.tsx`.
- 세션 그래프: `hooks/useGraphSelection.ts`, `components/graph/SessionGraph.tsx`.
- 인증 복귀: `app/login/page.tsx`, `proxy.ts`, `components/guest/LoginScreen.tsx`. 인증 체크를 우회하지 않고 복귀 경로와 문구만 정리했다.
- 테스트: `hooks/wiki/navigation.test.ts`, `components/graph/GlobalWiki.spec.ts`, `GlobalGraph.spec.ts`, `components/wiki/WikiFlow.spec.ts`.
- 앞선 미커밋 `WikiPanels.tsx`, `useWorkspaceWiki.ts`는 더 이상 사용하지 않아 `/tmp/*-before-routes.*`로 보존했다. 페이지 전환을 숨겨진 패널로 흉내내지 않는다.

## 검증

로컬 PostgreSQL과 이미 실행 중인 같은 workspace의 `http://localhost:3000` 개발 서버를 사용했다. 3159 서버 시도는 기존 3000 dev lock으로 종료됐고 해당 connection-refused 실행은 기능 검증으로 집계하지 않았다.

```sh
npm run dev # 기존 서버가 없을 때만
node --env-file=.env.local node_modules/vitest/vitest.mjs run
GRAPH_TEST_URL=http://localhost:3000 WIKI_TEST_URL=http://localhost:3000 \
  node --env-file=.env.local node_modules/@playwright/test/cli.js test \
  components/graph/GlobalWiki.spec.ts components/graph/GlobalGraph.spec.ts \
  components/wiki components/graph/SessionGraph.spec.ts --workers=1
npm run lint
npx tsc --noEmit
npm run build
```

- Vitest: **21 files / 174 tests 통과**. safeWorkspacePath의 외부/비허용 경로 차단과 기본 선택 sessionId 생략 테스트 포함.
- Playwright 최종 결과는 아래 결과란 참조. 실제 Auth.js DB 세션 쿠키를 사용하며 앱에 테스트용 인증 우회는 없다.
- 실제 API 검증: 전체 그래프/위키 조회·출처 target·직접 링크·새로고침·브라우저 history·로그인 복귀 destination·검색·삭제·데이터 보존.
- mock 검증: WikiFlow의 채팅/그래프/위키 응답과 생성/실패/재시도; GlobalWiki 생성/보완 POST/job status 및 실제 DB fixture 반영. AI 비용이 발생하는 실제 프로바이더 생성과 Google OAuth consent 화면은 미검증이다.
- 기존 SessionGraph 탭 복귀 1500ms assertion은 변경/삭제/skip하지 않았다. 이 실패는 사용자 제공 baseline에서 재현된 별도 문제다.
- production build에서 `/wiki`, `/wiki/[conceptId]` 출력 확인. lint·TypeScript 통과.
- 화면: `/tmp/global-independent-{desktop,mobile}.png`, `/tmp/global-wiki-{desktop,mobile}.png`, `/tmp/wiki-index-independent-desktop.png`. 데스크톱 1440×1000, 모바일 390×844. 개발 서버 indicator는 제품 UI가 아니다.
- detector: `/tmp/wiki-pages-detect.json` = `[]`.

## 디자인 근거 및 범위

토스 스킬의 [크고 복잡한 제품, 과감하게 갈아엎기](https://toss.tech/article/mydoc)의 목표/맥락/노동 비용, [좋은 에러 메시지를 만드는 6가지 원칙](https://toss.tech/article/how-to-write-error-message)의 다음 단계 안내, [시니어 사용자가 어려워하는 UX 5가지](https://toss.tech/article/senior-usability-research)의 동작 인지와 스크롤 발견 기준을 적용했다. 독립 경로·너비·패딩 수치는 **아티클에 근거 없음**인 이 제품의 설계 결정이다.

기존 Pretendard·v0.1 토큰·공통 Button·ReactFlow를 유지했다. DESIGN.md의 v0.2는 별도 검토 화면이므로 제품 전체에 적용하지 않았다. DESIGN.md/공통 설정/의존성/스키마를 이 작업의 부수 효과로 바꾸지 않았다.

## 최종 결과

- Playwright: **28개 중 27개 통과, 기존 실패 1개 재현**. 전체 그래프 6, 위키 통합 5, 위키 9 전부 통과. 세션 그래프 7개 통과, 기존 `SessionGraph.spec.ts:342` 1500ms 탭 복귀 assertion만 실패했다. 해당 spec은 수정하지 않았다.
- 중간 검증에서 발견한 카메라 복원 회귀와 위키 없는 노드의 개념 관리 중 이동 문제는 수정하고 재검증했다. 예전 사이드바 토글 assertion은 새 전체 화면 헤더의 키보드 이동 검증으로 바꿨다. timeout을 늘려 실패를 숨기지 않았다.
- 독립 UI finish review: **SHIP**, 지정 화면 5개에서 필수 수정 사항 없음. 이는 코드·화면 리뷰이며 별도의 실제 AI/OAuth 또는 스크린리더 인증을 뜻하지 않는다.
- 최종 lint·TypeScript·production build·diff check 통과. Vitest 로그 `/tmp/wiki-routes-vitest.log`, E2E 로그 `/tmp/wiki-routes-e2e.log`.
- 남은 검증: 실제 Google OAuth, 실제 AI 생성, 장문 실데이터/스크린리더 심층 검사. 기존 탭 복귀 polling 문제는 별도 작업으로 남는다. 전체 그래프 이웃 확장 검색은 승인되지 않아 변경하지 않았다.
- 기존 변경을 보존했고 commit/push는 수행하지 않았다. 다른 작업의 DESIGN.md v0.2 검토안과 기존 테스트 산출물을 덮어쓰거나 삭제하지 않았다.

이전 [전체 그래프–위키 통합 인계](06-global-graph-wiki-integration.md)의 분할 읽기/위키 보완 안내/재로그인 경로 제한 기록은 이 문서의 후속 구현으로 대체된다.
