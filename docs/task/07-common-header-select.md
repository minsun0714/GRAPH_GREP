# 공통 헤더 · Select 인계

## 구현
- 인증된 대화·전체 그래프·위키 화면에 `WorkspaceHeader`를 공통 배치했다. 현재 메뉴는 `aria-current`로 표시하며 모바일에서도 세 메뉴를 숨기지 않는다.
- 대화 목록 사이드바는 대화에서만 보인다. 전체 그래프/위키는 독립 본문을 유지한다. 기존 `GlobalGraphShell`의 중복 헤더를 제거했다.
- `useWorkspaceNavigation`은 사용자별 QueryClient에 마지막 대화 경로를 기억한다. 헤더로 돌아오면 기존 대화와 초안을 이어간다. 새로고침을 넘는 마지막 경로 저장은 하지 않는다.
- 사용자 승인 후 `@radix-ui/react-select` ^2.4.2를 추가했다. [공식 접근성·키보드 계약](https://www.radix-ui.com/primitives/docs/components/select)을 사용한다.
- `components/ui/Select.tsx`: label, value/options/onValueChange, disabled, required, error/description, 빈 상태, 선택 해제 지원. 옵션 value는 고유한 비어 있지 않은 문자열을 사용한다. 필수 입력은 선택 해제를 허용하지 않는다.
- Portal에도 기존 gg-system/Pretendard 토큰을 적용한다. 긴 옵션은 줄바꿈하고 선택값은 말줄임한다. 팝업은 화면 경계 안에서 스크롤한다. 옵션 포커스는 잘리는 외곽선 대신 highlighted 배경으로 표시한다.
- 위키 문단 출처 선택을 공통 Select로 교체했다. 선택은 문단 컨텍스트만 변경하며 AI 보완을 자동 실행하지 않는다.
- `/design-system/select`에서 기본·disabled·빈 상태·required/error·긴 옵션을 확인할 수 있다.

## 변경 경계
- UI: `components/navigation/WorkspaceHeader.tsx`, `components/chat/ChatWorkspace.tsx`, `components/graph/GlobalGraph.tsx`, `components/graph/GlobalGraphShell.tsx`(삭제), `components/wiki/WikiReader.tsx`, `components/ui/Select.tsx`
- 훅: `hooks/useWorkspaceNavigation.ts`, `hooks/useWorkspaceUI.ts`, `hooks/useSelectPreview.ts`
- 미리보기: `app/design-system/select/page.tsx`, `components/design-system/SelectPreview.tsx`
- 의존성: `package.json`, `package-lock.json`
- 테스트: `components/ui/Select.spec.ts`, `components/graph/GlobalWiki.spec.ts`, `components/graph/GlobalGraph.spec.ts`
- API·Prisma·AI 서버, 기존 검색 계약과 위키 target resolver는 변경하지 않았다.

## 검증 방법
실제 로컬 PostgreSQL과 실행 중인 개발 서버(3000)가 필요하다.

```sh
npm run lint
npx tsc --noEmit
npm run build
node --env-file=.env.local node_modules/vitest/vitest.mjs run
GRAPH_TEST_URL=http://localhost:3000 WIKI_TEST_URL=http://localhost:3000 \
  node --env-file=.env.local node_modules/@playwright/test/cli.js test \
  components/ui/Select.spec.ts components/graph/GlobalWiki.spec.ts \
  components/graph/GlobalGraph.spec.ts components/graph/SessionGraph.spec.ts \
  components/wiki --workers=1
```

- Vitest 21 files / 174 tests 통과. lint·TypeScript·production build 통과.
- Playwright는 실제 Auth.js DB 세션 쿠키와 실제 API를 사용한다. AI 생성/작업 완료 및 오류·지연 테스트만 interception으로 주입한다. 실제 Google OAuth/AI 호출은 검증하지 않았다.
- 데스크톱 및 390/320px Select 팝업을 화면으로 확인했다. 별도 finish review에서 발견한 옵션 포커스 링 잘림을 수정했다.
- 초기 전체 브라우저 실행은 파일별 기본 포트가 달라 연결 실패했다. 위 명령처럼 두 URL을 실행 중인 서버로 지정해야 한다.
- 최초 Select assertion은 Next.js 전역 route announcer의 빈 alert까지 집계했다. 컴포넌트 오류 문구로 범위를 좁혔다.
- 위키 뒤로 가기 테스트는 중간 그래프 이동 완료를 URL로 기다리도록 수정했다. 기존 사이드바 부재 assertion은 이제 그래프/위키 모두 성립하므로 이동 완료 증거가 아니었다.

## 후속 사용자 피드백: 화면 간소화
- 대화 우측 상단 새 대화 버튼을 제거했다. 새 대화는 사이드바 한 곳에서 시작한다.
- 헤더 로그아웃은 아이콘만 표시하며 접근 가능한 이름과 툴팁을 유지한다.
- 사이드바 토글은 사이드바 상단으로 이동했다. 접으면 56px 세로 레일과 아이콘만 남는다.
- `useSidebarResize`로 데스크톱 사이드바를 224~420px 범위에서 드래그한다. separator 포커스 후 좌우 방향키(16px), Home/End도 지원한다. 모바일은 기존 오버레이와 Escape/포커스 복원을 유지한다. 너비는 현재 workspace 생명주기 동안 보존한다.
- 전체 그래프의 제목·설명·검색 설명·갱신 버튼·개수 표시 영역을 제거했다. 스크린리더용 제목/개수 알림은 유지한다. 검색 아이콘을 누르면 검정 패널 위에 검색 입력이 열리고 자동 포커스한다. Escape로 닫으면 아이콘에 포커스를 돌린다. 닫아도 검색 조건은 유지되며 아이콘 점으로 필터 적용을 표시한다.
- 새로고침 버튼 대신 기존 창 복귀/온라인 복귀 및 위키 변경 invalidation 갱신을 유지한다. 오류 때는 재시도를 제공한다. 검색 계약 자체는 변경하지 않았다.
- 위키 상세의 내 위키 및 위키 목록으로 돌아가기 버튼을 제거했다. 대화/전체 그래프에서 들어온 경우의 문맥 복귀 버튼은 유지한다.
- 출처 선택은 아코디언이 아닌 항상 보이는 영역이다. 선택만으로 보완하지 않는 규칙은 그대로다.
- 추가 파일: `hooks/useSidebarResize.ts`, `hooks/useGraphSearch.ts`, `components/graph/GlobalGraphSearch.tsx`. `WikiDocument.tsx`, `WikiLive.spec.ts`도 중복 버튼 제거에 맞췄다.
- 그래프 드래그 테스트 시작점이 새 검색 아이콘과 겹쳐 실패해 캔버스 빈 영역으로 옮겼다. 제거된 버튼을 사용하는 테스트는 헤더 이동/기존 창 복귀 이벤트로 갱신했다. 테스트 삭제나 timeout 증가는 하지 않았다.

### 검증 기록
- 헤더/Select 단계: Playwright 32개 중 31개 통과, 기존 탭 복귀 폴링 1개 실패. Select 3개 모두 통과(키보드·에러·320/390/1440px).
- 간소화 전용 E2E: 사이드바 드래그·방향키·레일·모바일 Escape·검색 포커스·위키 출처 노출 통과.
- 300노드 검색은 빌드와 병행한 실행에서 팝업 입력 대기 실패가 한 번 발생했다. 빌드 종료 후 동일 테스트 수정 없이 단독 재실행 통과. 빌드 간섭으로 의심하지만 원인을 확정하지 않았다.
- 위키 독립 URL 테스트는 삭제한 버튼을 참조한 잔여 구문을 헤더 링크로 교체한 뒤 통과. 헤더의 내 위키는 `/wiki` 기본 목록으로 이동하므로 검색 초기화가 정상이다. 브라우저 뒤로 가기는 기존 URL 검색 상태를 유지한다.
- 후속 production build·lint·TypeScript 통과. 디자인 detector 결과 `[]`. 새로운 독립 finish review에서 추가 확정 문제 없음.
- 화면 캡처: `/tmp/sidebar-rail.png`, `/tmp/sidebar-expanded.png`, `/tmp/sidebar-mobile.png`, `/tmp/graph-search-dark.png`, `/tmp/graph-search-mobile.png`, `/tmp/wiki-source-expanded.png`.
- 후속 그래프/위키 회귀 30개 실행: 26 통과/4 실패. 이 중 300노드 검색, 제거된 위키 버튼, 제거된 상단 새 대화 버튼의 3개는 단독 재검증 통과했다(상단 새 대화 테스트는 사이드바 `새 대화 시작`으로 교체). 최종 미해결은 기존 `SessionGraph.spec.ts` 탭 복귀 후 1500ms assertion 1개다. 이 알려진 테스트와 timeout은 변경하지 않았다.
- `components/graph/SessionGraph.spec.ts`의 새 대화 클릭 경로도 변경 파일에 포함된다.
- 마무리 시점에 `components/chat/ChatInterface.tsx`의 별도 변경이 관찰됐다. 이번 작업에서 수정한 파일이 아니므로 보존했다. 커밋·push는 실행하지 않았다.

### 대화 화면 후속 정리
- 사이드바의 시각적 `대화 목록` 제목을 제거하고 토글을 우측 정렬했다. 접근성용 aside 이름은 유지했다.
- 질문 입력창의 전송/중단 버튼을 우측 정렬했다. 기존 별도 변경이 있던 ChatInterface는 현재 내용을 보존하고 정렬 클래스만 수정했다.
- 현재 세션의 노드가 없으면 우측 패널 및 모바일 그래프 탭을 숨긴다. SessionGraph는 숨겨진 상태에서도 조회/추출 폴링을 유지하여 첫 노드 생성 시 자동 표시한다. 새 대화에는 빈 그래프 안내 패널을 렌더링하지 않는다.
- `useSessionGraphPresence`는 같은 QueryClient 캐시를 비활성 observer로 구독하므로 별도의 폴링을 시작하지 않는다. 노드 없는 상태에서 조회/추출 실패 시 패널 대신 대화 영역에 작은 재시도 안내를 제공한다.
- 기존 그래프 생성·모바일 탭 전환, 지연 조회 중 대화 사용, 빈 그래프→노드 생성 표시 및 버튼 좌표를 Playwright로 검증했다. 실제 Auth.js DB 세션 + graph/chat API fixture(실제 AI 미호출)를 사용했다.
- lint·TypeScript 통과. 화면 캡처 `/tmp/chat-empty-graph.png`, `/tmp/chat-generated-graph.png`, `/tmp/chat-right-controls-mobile.png` 및 독립 finish review에서 확정 문제 없음.

### 사이드바 상단 도구 한 줄 통합
- 승인한 1안 적용: 새 대화 시작을 좌측, 접기 버튼을 우측에 한 줄 배치했다. 토글 단독 행과 별도의 새 대화 행을 합쳤다.
- 새 대화 액션은 ChatWorkspace 상단으로 이동하고 SessionSidebar는 목록 관리에 집중하도록 onNew prop/중복 버튼을 제거했다. 접힌 레일·너비 조절·모바일 drawer 유지.
- Playwright 3개 통과: 버튼의 같은 줄/좌우 좌표, 새 대화 시작, 모바일 Escape, 접기/펼치기, 드래그·키보드 리사이즈. lint·TypeScript·diff check 통과, detector `[]`.

## 사이드바 토글을 로고 헤더로 통합
- 실제 대화 화면에 승인된 `/design-system/sidebar` 시안을 적용. 로고 영역의 폭·배경·오른쪽 경계를 대화 목록과 공유하며 리사이즈에도 정렬 유지.
- 접기 버튼을 헤더로 이동. 접힌 목록은 56px 레일을 남기지 않고 숨김. 전체 너비 `+`, 목록 항목 ⋮ 유지.
- 전체 그래프·위키에는 대화 목록 토글을 표시하지 않음. 모바일은 헤더에서 열고 drawer 내부 닫기 버튼/Escape/배경으로 닫으며 헤더 버튼에 포커스 복귀.
- 변경: ChatWorkspace.tsx, WorkspaceHeader.tsx, GlobalWiki.spec.ts. API·DB 변경 없음.
- 검증: lint·TypeScript 통과. Playwright 3개 통과(헤더 화면 이동, 실제 API fixture의 리사이즈/접기/폭 정렬, mock 대화 모바일 Escape/포커스/넘침). 데스크톱·모바일 캡처 확인. Google OAuth·AI 호출은 이번 검증에 포함하지 않음.

## 채팅·위키 공통 접힘 레일 (최신)
- 앞선 완전 숨김 정책을 사용자 승인에 따라 대체: 데스크톱 접힘 시 56px 레일을 헤더부터 본문 끝까지 유지하고 로고는 오른쪽으로 이동.
- 토글 아이콘 중심 높이는 열림/닫힘 모두 동일. 열림에는 로고 오른쪽, 닫힘에는 레일 가운데(x=28px). 공통 WorkspaceHeader가 채팅/위키 목록의 이름·controls를 받음.
- 위키에도 동일한 헤더/목록 폭 정렬 및 접기 적용. 위키 목록은 숨김 상태에서도 마운트를 유지해 검색/페이지네이션/스크롤을 보존. 채팅과 위키의 데스크톱 열림 상태는 분리.
- 모바일은 기존 채팅 drawer, 위키 목록↔본문 전환을 유지. 전체 그래프에는 레일/토글 없음.
- 검증: lint·TypeScript·diff check 통과, Playwright 4개 통과. 채팅/위키 각각 토글 중심 y 불변·접힘 x=28px·56px 레일·열림 헤더/목록 폭 일치를 검사. 위키 검색/페이지네이션/읽기 위치 및 모바일 회귀 포함. 캡처 확인. 서버 변경 없음.

### 위키 리사이즈 보완
- 빠졌던 위키 목록 너비 조절을 추가. 공통 SidebarResizeHandle/useSidebarResize를 채팅과 위키가 공유하며 폭 상태는 독립적으로 보존한다. 위키 초기 352px, 범위 224–420px.
- 드래그·좌우 방향키·Home/End 지원, 접기/펼치기 후 폭 유지, 헤더와 목록이 같은 CSS 변수를 사용. 모바일은 전체 너비 목록 유지.
- API·의존성 변경 없음. lint·TypeScript 통과.

### 페이지 간 너비 유지 (최신)
- 채팅·위키의 별도 너비 상태를 하나로 통합. 마지막 설정을 사용자별 localStorage 키로 보관하여 일반 이동·직접 URL 이동·새로고침 후 복원한다.
- useSyncExternalStore로 hydration 시 서버 기본값(288px)과 저장값을 안전하게 연결. 저장값 범위/유한수 검증, 저장 차단 시 탭 내 메모리 fallback. 다른 계정의 저장 키를 사용하지 않는다.
- 데스크톱 접힘 폭은 계속 56px이며 마지막 펼침 폭을 덮어쓰지 않는다. 모바일 레이아웃은 변경 없음.
