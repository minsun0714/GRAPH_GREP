# 전체 그래프–위키 통합 인계 (2026-12-06)

> 후속 사용자 승인으로 위키는 독립 페이지, 전체 그래프는 사이드바 없는 전체 화면으로 변경됐다. 이 문서의 분할 화면 설명은 최초 통합 기록이며 최신 UI·검증은 [독립 페이지 UX 인계](05-wiki-pages-ux.md)를 따른다.

## 브랜치 확인

- 작업 브랜치: `feat/wiki` (작업 시작 HEAD `1238995`).
- `git fetch origin` 후 `origin/main=288407a` 확인. 이 커밋은 전체 그래프 PR #7의 merge commit이며 `84f1bb8`(전체 그래프 구현)을 포함한다.
- `origin/main`과 `origin/minsun0714/feat-global-graph` 모두 현재 위키 브랜치의 ancestor다. 따라서 중복 merge/cherry-pick 없이 이미 통합된 코드를 연결했다.
- 양쪽 구현·스키마·테스트를 비교했다. 전체 그래프는 Prisma 변경이 없었으며, 위키 브랜치의 Wiki/WikiSection/WikiJob 모델·마이그레이션을 그대로 사용한다. 새 테이블·복제 데이터·의존성·설정 변경은 없다.

## 구현 및 계약

### 서버 target

- `getGlobalGraph`는 공통 `computeWikiTargetForNodes`를 사용한다. graph 및 target 조회는 동일 RepeatableRead 트랜잭션 안에서 수행한다.
- 배치 resolver의 `sessionId`를 optional로 확장하고 optional transaction client를 받는다. 기존 세션 그래프 호출은 그대로 유효하다.
- sessionId 없는 전체 그래프에서는 출처 세션 조회를 하지 않는다. 첫 문단 → 문단 없는 문서 순으로 공통 resolver가 결정한다. 같은 order일 때 stableKey로 안정적으로 정렬한다. 위키가 없으면 null이다.
- target을 node에 주입한 **뒤** revision을 계산하므로 생성·삭제·문단 target 변경이 revision에 반영된다. 본문만 바뀌고 target이 같으면 graph revision이 같을 수 있다(본문은 wiki revision이 담당).
- 사용자 소유권 필터를 유지/보강했다. ID 임의 병합, 반환 개수 제한, 별도 전역 개념 저장소는 없다.

### 프론트엔드

- `ConceptSelection`은 기존 `{ conceptId, sessionId?, wikiTarget }`를 유지한다. 기본 선택은 sessionId를 생략한다. 사용자가 출처 버튼을 누른 경우에만 sessionId를 전달한다.
- 기본 위키 노드 선택은 실제 WikiReader를 즉시 연다. 출처 버튼은 해당 sessionId로 위키 API를 읽어 서버의 target을 따른다. 클라이언트 문단 선택 규칙은 추가하지 않았다.
- 위키 없는 노드를 선택하면 기존 위키 reader를 닫고 개념 설명·출처를 표시한다. 출처별 `이 출처로 위키 만들기`에서 생성 컨텍스트를 선택한다. 출처 없는 개념도 그대로 표시한다.
- ChatWorkspace의 navigation을 context로 공유하고 WikiPanels를 재사용한다. `/graph`의 사이드바 `내 위키`도 동일 목록·검색·삭제 UI를 연다.
- 데스크톱은 그래프/선택을 유지한 채 옆에서 읽고, 모바일은 reader를 전체 폭으로 연다. 그래프를 unmount하거나 자동 fit하지 않아 검색·선택·갱신·복귀 때 사용자 시점을 보존한다. 좁아진 그래프가 일부 잘려 보이면 기존 `화면 맞춤`으로 사용자가 명시적으로 조정할 수 있다.
- 전체 그래프를 TanStack Query `[graphs, global, q]`에 연결했다. 기존 위키 완료·삭제의 `graphs` invalidation이 실제 global graph GET을 재실행한다. 갱신/실패 중 마지막 성공 canvas는 보존한다.
- 세션 그래프/대화 복귀의 초안·스크롤 보존 구조는 유지했다. 위키 본문 편집과 자동 보완은 추가하지 않았다.

### 보존된 검색 계약

q는 이름/별칭이 일치하는 노드와 **그 노드 사이의 관계만** 반환한다. `port forwarding` 검색 시 검색과 무관한 이웃이 안 나오는 것은 정상이다. 이웃 확장은 승인되지 않은 별도 개선 사항으로 남긴다.

## 변경 파일

| 구분                          | 파일                                                                                                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 서버 resolver 및 snapshot     | `lib/wiki/target.ts`, `lib/graph/globalGraph.ts`                                                                                                                                                  |
| 공통 query key 및 global hook | `lib/query/client.ts`, `hooks/useGlobalGraph.ts`                                                                                                                                                  |
| workspace navigation          | `hooks/useWorkspaceWiki.ts`(신규), `hooks/useGlobalWikiNavigation.ts`(신규), `hooks/useWikiNavigation.ts`                                                                                         |
| 그래프/reader 조합            | `app/(app)/graph/page.tsx`, `components/graph/GlobalGraphWorkspace.tsx`(신규), `components/graph/GlobalGraph.tsx`, `components/graph/GlobalConceptPanel.tsx`, `components/chat/ChatWorkspace.tsx` |
| 재사용 위키 UI                | `components/wiki/WikiPanels.tsx`(신규), `WikiReader.tsx`, `WikiList.tsx`, `WikiSource.tsx` (각 `components/wiki/` 아래)                                                                           |
| 검증                          | `app/api/graph/route.test.ts`, `components/graph/GlobalWiki.spec.ts`(신규)                                                                                                                        |
| 계약/인계                     | `docs/API_SPEC.md`, `docs/task/06-global-graph-implementation.md`, 이 문서                                                                                                                        |

## 실행 방법

기존 `.env.local`의 DB/Auth 설정과 마이그레이션이 적용된 로컬 PostgreSQL을 사용한다. 환경변수 값은 이 문서나 커밋에 포함하지 않는다.

```sh
npm run dev -- -p 3159
# 브라우저 http://localhost:3159/graph (실제 로그인 필요)
node --env-file=.env.local node_modules/vitest/vitest.mjs run
GRAPH_TEST_URL=http://localhost:3159 WIKI_TEST_URL=http://localhost:3159 \
  node --env-file=.env.local node_modules/@playwright/test/cli.js test \
  components/graph/GlobalWiki.spec.ts components/graph/GlobalGraph.spec.ts components/wiki \
  --workers=1 --output=/tmp/graph-wiki-integration-results
GRAPH_TEST_URL=http://localhost:3159 \
  node --env-file=.env.local node_modules/@playwright/test/cli.js test \
  components/graph/SessionGraph.spec.ts --workers=1 --output=/tmp/wiki-session-regression
npm run lint
npx tsc --noEmit
npm run build
```

Playwright에는 설치된 Chrome이 필요하다. 현재 검증은 이미 실행 중인 3159 개발 서버를 사용했다. 초기 3161 시도는 서버 미실행으로 connection refused였고, 테스트 통과 결과로 집계하지 않았다. 샌드박스의 로컬 네트워크 제한 때문에 DB/브라우저 명령은 승인된 외부 실행을 사용했다.

## 검증 결과 및 실제/mock 구분

- Vitest: **20 files / 158 tests 통과**. 실제 PostgreSQL을 사용하는 API 통합 테스트이며 Auth.js만 테스트에서 mock한다. global graph에 기본/출처 target 일치, 변경 revision, 실제 wiki DELETE 후 노드/관계 보존, 세션 삭제 후 orphan wiki/개념/관계 보존, 개념 삭제 반영, 사용자 격리, 빈 문서 및 동률 target 테스트를 추가했다. DB mock은 없다.
- Playwright 전체 그래프/위키: **18개 통과** (기존 GlobalGraph 6 + 신규 GlobalWiki 4 + 기존 Wiki 8).
  - GlobalGraph 정상 흐름, GlobalWiki 정상 읽기/출처/삭제, WikiLive는 실제 Auth.js DB 세션 쿠키와 실제 API를 사용한다. 앱 인증 우회 코드를 추가하지 않았다.
  - GlobalWiki 생성/보완은 POST와 job polling 응답만 가로채고 fixture를 실제 DB에 반영한다. 그 이후 실제 graph/wiki GET 및 실제 DELETE로 target/revision 갱신을 확인한다. **실제 AI 생성/백그라운드 작업 실행을 검증한 것은 아니다.**
  - 기존 WikiFlow의 질문→노드→생성→문단→원본→복귀/초안·스크롤, 실패 재시도·목록·검색·삭제 시나리오는 API interception 기반이다. 실제 API 검증과 구분한다.
  - 오류·지연 시나리오는 route interception으로 주입했다.
- SessionGraph 회귀: **7개 통과 / 알려진 기존 실패 1개 재현**. `hidden document stops active polling and visible immediately refreshes; read errors retain graph`의 `SessionGraph.spec.ts:342`에서 탭 복귀 후 노드 표시 1500ms assertion 실패. 사용자 제공 baseline과 같은 지점이며 테스트 삭제/skip/timeout 확대를 하지 않았다. 이번 작업에서 해당 테스트/세션 polling 구현은 수정하지 않았다. 원본 비교 재실행은 사용자 제공 이전 증거이며 이번 실행의 새 비교 결과로 주장하지 않는다.
- ESLint·TypeScript·production build 통과. `git diff --check` 통과.
- 데스크톱 1440×1000, 모바일 390×844 화면·키보드 이동·target focus·가로 overflow·검색/갱신 camera 보존 확인.
- Impeccable detector: `[]`. 독립 UI reviewer disposition **ship**. 기존 DESIGN.md의 Pretendard·토큰·teal 강조·경계선과 일치하며 디자인 시스템 파일은 변경하지 않았다.
- 화면 증거: `/tmp/global-wiki-desktop.png`, `/tmp/global-wiki-mobile.png`. SessionGraph 테스트가 `.impeccable/review` 경로를 덮어쓰므로 최종 증거는 이 별도 경로를 기준으로 한다.

## 남은 작업 / 제한

1. 실제 Google OAuth 로그인과 실제 AI 위키 생성·보완·장기 작업 실행은 이번 검증에 포함하지 않았다. 실제 비용/프로바이더 자격 증명이 필요한 별도 수동 검증이다.
2. 알려진 세션 그래프 visibility polling 실패는 별도 수정 대상이다. 기존 그래프 추출 백엔드 문제를 이 작업에서 중복 수정하지 않았다.
3. 비차단 UI 후속: sessionId 없는 위키의 재로그인 returnTo가 기존 `/chat`이며 `/graph` 복귀 컨텍스트 전달은 미구현. 위키 보완 안내 문구가 아직 “관련 대화의 그래프”로 되어 있어 전체 그래프 출처 액션까지 아우르는 문구 개선 여지가 있다.
4. 이웃 확장 검색, 대규모 그래프 부분 로딩, 위키 편집은 이번 범위 밖이다.
5. Impeccable가 보고한 기존 setup drift는 요청 범위 밖이므로 자동 수정하지 않았다.

변경은 위키 브랜치 작업 트리에 있으며 새 commit/push는 수행하지 않았다. 기존 `test-results/`는 삭제하지 않고 시작 시 `/tmp/wiki-integration-existing-test-results`에 보존했다.

### PR 마감: 갱신 실패 안내 복원
- 전체 그래프 갱신 실패 시 마지막 성공 그래프를 보존하지만, Toast 전환 과정에서 기존 데이터임을 알리는 문구가 빠져 있었다.
- 오류+기존 그래프+비인증오류가 아닌 경우 재시도 영역에 ‘마지막으로 불러온 결과를 표시하고 있어요.’ 상태 안내 복원. 정상 화면은 변경하지 않음.
- GlobalGraph 오류/재시도/데이터 보존/401 테스트 1개 통과(8.2s), lint·TypeScript 통과. assertion 삭제나 timeout 확장 없이 수정.
