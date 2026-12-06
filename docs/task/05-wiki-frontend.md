# ⑤ 위키 프론트엔드 인계

## 구현 및 연결

- `ChatWorkspace → SessionGraph.onOpenWiki`를 연결했다. 노드를 선택하면 대화 본문 영역이 즉시 위키 읽기로 바뀐다. 그래프 선택과 화면 위치는 유지한다. 이미 선택한 노드를 다시 눌러도 위키를 연다.
- `GET /api/wiki/:conceptId?sessionId=...`의 **반환 target만** 이동·강조·키보드 포커스에 사용한다. 그래프 snapshot의 sectionKey를 전송하거나 클라이언트에서 출처 순위를 다시 계산하지 않는다. 삭제된 세션의 `NOT_FOUND`는 세션 조건 없이 한 번 재조회한다.
- 위키가 없으면 개념 설명과 `위키 만들기`; 있는 위키는 명시적인 `이 대화로 보완하기`만 생성 요청한다. pending/running/completed/failed, unchanged, 요청 실패, polling 실패 복구를 표시한다.
- POST 접수 여부가 불명확할 때는 같은 멱등성 키를 유지한다. 실패한 작업의 수동 재시도는 새 키를 사용한다. 409 `details.jobId`가 있으면 해당 작업을 조회한다. 완료 후 위키·목록·그래프·개념 쿼리를 무효화한다.
- 원본 대화는 대화 본문 영역 안의 읽기 화면으로 이동한다. 오래된 출처 메시지는 이전 페이지를 조회해서 찾는다. 삭제된 원본은 출처 없음 안내를 보여주고 깨진 링크를 만들지 않는다.
- 원래 대화 DOM을 unmount하지 않고 `invisible`/`inert`로 보존한다. 복귀 시 저장한 scrollTop과 포커스를 복원하며, 질문은 기존 ChatController가 계속 소유한다. 출처 화면을 보다가 복귀해도 초안이 유지된다. 출처 확인 후 위키로 돌아올 때도 위키의 읽던 스크롤과 출처 버튼 포커스를 복원한다.
- 내 위키 목록: 명시적 검색, cursor 기반 더 보기, 검색 결과 없음/첫 사용 빈 상태, 실패 재조회, native dialog 삭제 확인과 Escape/포커스 복귀. 삭제는 위키만 제거하고 개념·관계·대화가 남는다는 영향을 알린다.
- 모바일은 기존 대화/그래프 전환을 재사용한다. 위키 읽는 동안 탭 이름은 위키로 표시한다. 기존 개념 수정·삭제는 그래프 하단 `개념 정보 관리`로 유지한다. 위키 본문 편집 UI는 없다.

## 담당 경계 / 변경 파일

Claude와 `05-wiki-contract.md`의 DTO·API·오류·작업 상태를 맞췄다. `types/api.ts`의 `Wiki`, `WikiSectionDto`, `WikiJob`은 Claude 소유이며 프론트에서 import한다. `@vercel/functions`와 package 파일도 Claude의 서버 실행용 변경이다.

Codex 변경:

- `components/chat/ChatWorkspace.tsx`
- `components/graph/{KnowledgeGraph,NodeDetailPanel,SessionGraph}.tsx`, `SessionGraph.spec.ts`
- `hooks/useGraphSelection.ts`
- `components/wiki/{WikiReader,WikiSources,WikiSource,WikiList}.tsx`
- `hooks/useWiki{Navigation,Reader,Anchor,Source,SourceNavigation,List}.ts`
- `hooks/wiki/{contracts,apiAdapter}.ts`, `apiAdapter.test.ts`
- `components/wiki/{WikiFlow,WikiLive}.spec.ts`
- 이 인계 문서

Codex는 API route, Prisma, AI 서버 코드, 공통 타입·의존성·설정 파일을 수정하지 않았다. 백엔드 변경은 Claude 커밋 `8352a43`을 기준으로 연동 검증했다.

## mock / 실제 연동 구분

**제품 코드:** 주입 가능한 `WikiAdapter`의 기본값은 실제 same-origin `wikiApiAdapter`이다. 실패 시 mock 콘텐츠로 대체하지 않는다. mock은 Playwright의 교체 가능한 HTTP adapter(`page.route`)에만 있다.

**mock 검증:** 실제 Auth.js DB 세션을 발급하지만 채팅·그래프·위키 응답은 intercept한다. 질문 → 노드 → 생성 → 관련 문단 → 원본 대화 → 복귀 → 초안/스크롤 복원 및 동일 노드 재진입을 검증한다. AI 호출·실제 생성 성공의 증거는 아니다.

**실제 API 검증:** `WikiLive.spec.ts`는 HTTP interception 없이 실제 인증·DB·그래프·위키 조회/검색/삭제를 사용한다. 테스트 전용 유저/대화/메시지/위키를 생성하고 유저 cascade로 정리한다. 같은 개념의 두 세션이 서로 다른 문단으로 이동하는지, 출처 대화, 원본 세션 삭제 후 위키 보존, 목록 검색·위키 삭제 후 개념 보존을 검증한다. 위키 내용은 테스트 fixture를 DB에 넣으며 실제 모델은 호출하지 않는다.

## 검증 결과

- Playwright 위키: mock 7개 + 실제 API/DB 1개, 총 8개 흐름 통과.
- 기존 그래프 회귀: 키보드 노드 선택/개념 수정·삭제, 모바일 전환, 실제 API/DB 그래프 CRUD 총 3개 통과.
- Vitest `hooks/wiki/apiAdapter.test.ts`: 7개 통과.
- 변경 프론트 파일 대상 ESLint 통과. `npx tsc --noEmit` 통과.
- `npm run build` 통과. 최초 sandbox의 Turbopack subprocess/port EPERM은 권한 승인 및 실패 캐시를 `/tmp`로 보존한 후 해결했다. webpack 모드는 프로젝트 Tailwind Turbopack loader가 적용되지 않아 검증에 사용하지 않는다.
- 1440×1000 / 390×844 실제 브라우저 캡처 확인, 모바일 가로 overflow 없음, 문단 포커스·출처·삭제 dialog 키보드 동작 확인.
- 독립 UI 리뷰에서 출처 확인 후 위키 읽던 위치 손실을 발견해 수정했으며, 문서 하단 출처를 키보드로 열고 복귀하는 회귀 테스트를 추가했다. 후속 리뷰는 해당 지적을 **Resolved — SHIP**으로 판정했다(해당 수정 범위의 판정).
- Impeccable mechanical detector 결과 `[]`. 기존 디자인 시스템 파일은 수정하지 않았다.

### 재실행

필요 환경변수: 기존 `DATABASE_URL`, `AUTH_SECRET` 및 앱의 기존 인증 설정. UI mock/읽기 테스트는 AI 키를 사용하지 않는다. 실제 서버 생성에는 기존 `AI_PROVIDER`, `AI_MODEL`, `AI_EXTRACT_MODEL` 및 선택한 provider 키가 필요하며 백엔드 문서를 따른다. 값은 기록하지 않는다.

```bash
npm run dev -- -p 3159
# 환경변수가 로드된 셸에서 실행 (로컬 env 파일은 커밋 금지)
npx playwright test components/wiki --workers=1
GRAPH_TEST_URL=http://localhost:3159 npx playwright test components/graph/SessionGraph.spec.ts \
  --workers=1 --grep 'node selection|mobile panel|real API'
npx vitest run hooks/wiki/apiAdapter.test.ts
npx tsc --noEmit
npm run build
```

서버 포트 변경 시 `WIKI_TEST_URL`을 지정한다. 최초 Prisma 모델 추가/generate 후에는 dev 서버를 재시작해야 기존 singleton에 새 모델이 반영된다.

## UI 판단 근거

이 작업은 새 브랜드가 아니라 기존 Read/Operate 화면 확장이다. 구성은 고정된 복귀·위키 제목 → 상태와 수동 작업 → 서버 선택 문단 및 주변 문맥 → 출처 순서다. 목록은 제목·검색 → 결과 행 → 더 보기이며 삭제만 modal로 보호한다.

- 불필요한 중간 링크를 제거: [2초만에 불필요한 클릭 없애는 4가지 방법](https://toss.tech/article/4-ways-for-minimum-input).
- 긴 작업 중 대화로 돌아갈 수 있게 함: [대출, 새로고침](https://toss.tech/article/27372), 스킬 `visual-style.md` §5.12.
- 오류를 흐름 안에서 설명하고 복구 액션 제공: [좋은 에러 메시지를 만드는 6가지 원칙](https://toss.tech/article/how-to-write-error-message).
- 의미색·선택색은 기존 토큰 재사용: [달리는 기차 바퀴 칠하기: 7년만의 컬러 시스템 업데이트](https://toss.tech/article/tds-color-system-update).
- 정확한 색/크기/간격은 **아티클에 근거 없음**: 기존 `DESIGN.md` v0.1 기준을 그대로 확장했다. 이미지·새 폰트·장식용 모션을 추가하지 않았다.

## 남은 작업과 제한

1. **실제 모델을 통한 질문 → 개념 추출 → 위키 생성/보완 전체 흐름은 미검증**이다. 실제 AI 비용/키와 서버 실행 환경을 포함한 최종 통합 확인이 필요하다. 이를 mock E2E 통과와 혼동하지 않는다.
2. 기존 그래프 추출 실행 수명, 재시도 멱등성/동시성, 개념명 정규화 문제는 이번 프론트 작업에서 수정하지 않았다. 실제 추출 결과가 정상적으로 그래프에 도착해야 위키 생성 진입을 검증할 수 있다.
3. 작업 실행 보장/timeout/stale 복구는 Claude의 백엔드 계약을 따른다. 프론트가 백그라운드 실행을 보장하지 않는다. 새로고침으로 클라이언트의 작업 ID를 잃은 경우 명시적으로 다시 요청하면 서버의 중복 작업 응답을 통해 연결한다.
4. 위키 목록은 현재 workspace 안의 화면이다. 별도 `/wiki` 라우트·공유 URL·본문 편집·자동 생성은 추가하지 않았다.
