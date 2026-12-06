# ④ 세션 그래프 프론트엔드 인계

## 담당 및 연결

- Claude와 `04-backend-contract.md`로 합의: 서버/API/Prisma 및 `types/api.ts`는 Claude, `@xyflow/react` 의존성·lockfile과 클라이언트는 Codex.
- 기존 학습 공간에 연결. 데스크톱(1280px 이상)은 대화 옆 그래프, 좁은 화면은 사용자가 승인한 대화/그래프 전환. 기존 Pretendard CDN과 v0.1 디자인, 채팅 입력·스트리밍·히스토리 유지.
- 새 프론트 환경변수 없음. 기본은 실제 same-origin API. 서버 장애 시 mock으로 자동 대체하지 않음.
- `createMockGraphAdapter(seed)`는 명시적 주입용. `SessionGraph.adapter`를 교체할 수 있음. 브라우저 계약 테스트는 HTTP 응답을 가로채며 실제 Auth.js DB 세션을 사용함.

## 변경 파일 (프론트 담당)

- `components/chat/ChatWorkspace.tsx`: 기존 채팅 옆 세션 그래프 및 모바일 전환.
- `hooks/chat/controller.ts`: completed SSE 수신 즉시 그래프 재조회 알림.
- `components/graph/{SessionGraph,KnowledgeGraph,ConceptNode,GraphNavigation,NodeDetailPanel}.tsx`, `graph.css`: 상태·탐색·개념 설명과 전역 변경 확인.
- `hooks/use{SessionGraph,GraphWorkspace,GraphPresentation,GraphSelection,ConceptEditor}.ts`: 화면/선택/편집 상태와 수명 관리.
- `hooks/graph/{contracts,apiAdapter,mockAdapter,controller,layout,edges,flowTypes}.ts`: DTO 검증·교체 경계·polling·안정적 증분 배치·재사용 관계 표현.
- `hooks/graph/{controller,layout}.test.ts`, `components/graph/SessionGraph.spec.ts`: 프론트 검증.
- `package.json`, `package-lock.json`: ReactFlow `@xyflow/react` 13 추가.
- `.impeccable/surfaces/components-graph-sessiongraph-tsx.md`: 기존 디자인을 계승하는 개발용 배치 계약. 캡처는 `.impeccable/review/` (gitignore).

## 상태/복원 정책

- 최초 진입·세션 전환: 해당 세션 전체 snapshot 조회. 요청 취소와 epoch 검사로 이전 세션 응답 무시.
- pending/running 동안 2초 polling. 문서 hidden 또는 모바일에서 그래프가 닫히면 중지, 재진입 즉시 조회. focus/online에도 재조회.
- SSE completed 즉시 재조회, 스트림 복구로 assistant 메시지가 추가된 경우에도 재조회.
- 실패·네트워크 오류는 기존 노드/관계를 지우지 않음. failed 추출만 수동 재시도. 중복 클릭 방지; 불확실한 전송 재시도에는 같은 멱등 키를 유지.
- revision이 같으면 snapshot 참조를 유지. 모든 노드/엣지/추출 상태 변경에 revision 갱신이 필요함(Claude에게 삭제 시 revision 누락 가능성 전달).
- 최초 노드 표시만 자동 맞춤. 새 노드는 빈 슬롯에 추가하고 기존 좌표·카메라 유지. 화면 맞춤은 사용자 액션.
- 세션 전환 중 좌표/카메라는 인증된 workspace의 메모리에 보관. 새로고침하면 서버 graph 데이터를 복원하고 초기 맞춤. 좌표 영구 저장 API는 없음.
- 개념 수정·삭제 전 모든 세션에 미치는 영향을 확인. 삭제는 세션에서 숨기기가 아님. 위키 cascade는 05단계 구현 책임.

## ⑤ 위키 인계 인터페이스

```ts
type ConceptSelection = {
  conceptId: string
  sessionId: string
  wikiTarget: WikiTarget | null
}
// SessionGraph props
onOpenWiki?: (selection: ConceptSelection) => void
```

- 노드 마우스/키보드 선택 시 이 콜백을 즉시 호출. 추가 링크 클릭 없이 ⑤의 reader가 열리도록 연결할 것.
- 콜백은 전달만 하며 위키 생성/읽기/관련 문단 선택을 구현하지 않음. null이면 “아직 작성된 위키가 없어요.” 표시. 가짜 문서 없음.
- `notifyGraphChanged(sessionId?)`: 위키 변경 완료 후 호출하면 현재 화면이 즉시 재조회(비활성이면 복귀 시 조회).
- ⑥ 재사용: `KnowledgeGraph`, `ConceptNode`, `GraphNavigation`, `createFlowEdges`, `placeNodes`, `GraphView`. 전체 그래프 API는 이번 작업에서 호출하지 않음.

## 검증 실행

```sh
# 필요한 기존 환경변수가 설정된 프로세스에서
npx vitest run hooks/graph hooks/chat
npx tsc --noEmit
npm run lint
npm run build
npm run dev -- -p 3104
GRAPH_TEST_URL=http://localhost:3104 npx playwright test components/graph/SessionGraph.spec.ts --workers=1
```

- 실제 인증·DB fixture에 `DATABASE_URL`, `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` 필요. 서버 시작/빌드에는 기존 `AI_PROVIDER`, `AI_MODEL`과 provider 설정도 필요. 값은 기록/커밋하지 않음.
- 테스트는 매 테스트 새 사용자/인증 세션을 만들고 사용자 cascade 삭제로 정리. AI 유료 호출 없음.
- 최종 검증 결과는 아래에 추가한다.

## 디자인 근거

캔버스 공간은 탐색에 남기고, 대기는 채팅을 막지 않으며, 복구 행동은 오류 옆에 둠. Toss의 지도 단순화·로딩·에러·스크린리더 사례를 참고. 정확한 색·간격·배치 값은 **아티클에 근거 없음**이며 `DESIGN.md` v0.1을 유지함. 디자인 시스템/폰트 설정 변경 없음.
ReactFlow 13은 `NodeChangeset.applyTo()`로 변경을 반영하고 fitView padding은 px/단위 문자열을 사용. 설치 소스와 [공식 v13 이행 문서](https://reactflow.dev/learn/troubleshooting/migrate-to-v13) 확인.

## 최종 검증 결과 — 2026-12-06

- `npm run build`: 통과 (실제 환경변수 로드). 최초 샌드박스 CSS worker 포트 오류는 캐시를 `/tmp/graphgrep-next-before-clean-20261206`에 보관하고 승인된 외부 실행으로 해소. 설정 변경 없음.
- `npm run lint`: 전체 오류/경고 0. `npx tsc --noEmit`, `git diff --check`: 통과.
- `npx vitest run hooks/graph hooks/chat`: **15 passed / 4 files**.
- production Playwright 그래프: **7 passed** (`/tmp/graph-ui-final-results`). 질문→완료→polling 갱신, 업데이트 후 카메라 유지, 세션 전환·새로고침, 실패 보존·재시도, 키보드 선택·이동 후 복원, 전역 수정·삭제 확인, 모바일 입력 보존, hidden 중지·visible 즉시 조회, 네트워크 오류 보존, 초기 로딩·빈 상태.
- 기존 채팅 production 회귀: **15 passed, 1 skipped** (실제 유료 AI opt-in). 그래프 테스트와 함께 실행한 회귀 결과이며, 그래프의 키보드 테스트 assertion/초기 포커스 대기를 수정한 후 위 7개를 별도 최종 통과시킴. `/tmp/graph-ui-production-results`에는 그 직전 통합 실행의 그래프 테스트 실패 기록도 남아 있음.
- **mock/실제 구분:** 질문→답변→자동 추출·실패/재시도는 API 응답 mock을 사용한 프론트 검증. 실제 인증 세션은 DB 기반. 별도 실제 API+DB smoke는 mock 없이 그래프 조회, 개념 PATCH, 새로고침 복원, DELETE와 DB 제거까지 통과. 유료 AI 답변/개념 추출의 실제 실행은 이번 프론트 검증에서 수행하지 않았으며 Claude의 서버 검증과 구분해야 함.
- 독립 UI 리뷰: **ship**. 문서 설명 및 키보드 좌표 보존 후속 지적을 반영하고 재검토에서 resolved 판정. DESIGN.md는 그래프 구현 설명 한 항목만 현행화; 시각 토큰은 유지.
- 최종 화면 확인: `.impeccable/review/desktop.png` (1440×1000), `mobile.png` (390×844). production 화면, 합성 테스트 콘텐츠, dev overlay 없음. 기계적 디자인 점검 결과 `[]`.
- 서버 협업 중 발견한 stale pending/running 복구와 revision의 삭제/수정 누락 가능성을 Claude에게 전달했고 서버 담당자가 보완함. 이 작업은 API route·DB·AI 서버 파일을 직접 수정하지 않음.
- 테스트용 production 서버: `http://localhost:3104/chat`. 기존 환경변수를 사용하며 `.env*`를 커밋하지 않음. 별도 커밋은 하지 않았음.

## 후속 범위

실제 위키 생성/조회/관련 문단 이동, 전체 그래프 화면과 API, 서버 좌표 영구 저장, 유료 모델 end-to-end 추출 검증은 완료로 주장하지 않음. ⑤는 위의 `ConceptSelection`과 `notifyGraphChanged`를 연결하면 됨.

## 그래프 시각 재설계 (2026-12-06)
- 사용자 승인: 관계에 따라 적절한 구조 선택, 노드·연결선·모바일을 포함한 그래프 전체 범위. 채팅/폰트/공통 토큰 유지.
- 변경: `hooks/graph/layout.ts` 첫 배치에서 연결 컴포넌트 분리, DAG 계층형, 전체 이웃을 가진 허브 중심형, 순환/무방향 링 배치. 알려진 위치는 유지하고 신규 노드만 인접 노드 기준 충돌을 피해 추가.
- `edges.ts`: 상대 위치에 따른 포트, 곡선 연결, 한글 레이블. `KnowledgeGraph`, `ConceptNode`, `GraphNavigation`, `graph.css`, `SessionGraph`: 점 배경/반복 위키 없음 제거, 간결한 노드와 하단 조절 UI. `useGraphPresentation`: 관계를 포함한 입력을 배치에 전달.
- API/DB/AI/공통 타입/의존성/설정 변경 없음. 운영은 실제 API adapter 그대로. 위키 전달 경계 `ConceptSelection { conceptId, sessionId, wikiTarget }` 유지; 실제 위키 없음 표시는 상세 패널에서 유지.
- 검증: TypeScript, ESLint 통과. hooks 단위 18개 통과. Playwright 그래프 8개 통과 (질문→응답→갱신, 카메라 유지, 세션/새로고침 복원, 실패/재시도, 편집/삭제 확인, 모바일/비활성 polling, 초기 상태, 중심형/순환형 캡처).
- 인증은 실제 테스트 DB 세션, 대화/추출은 mock 응답. 1개 테스트는 실제 API/DB 그래프 복원·개념 수정/삭제. 실제 AI 추출 호출 없음. 개발 서버 localhost:3000에서 검증; 3106은 기존 dev lock 때문에 실행되지 않아 첫 시도는 연결 거절, 3000으로 재검증 완료.
- 한계: 자동 배치는 휴리스틱이며 복잡한 밀집 그래프의 최적 교차 최소화를 보장하지 않음. 신규 추출마다 전체 재배치하지 않도록 의도적으로 안정성을 우선함.
- 독립 시각 리뷰의 5노드 허브 축소 지적을 반영: 좁은 패널에서 읽을 수 있도록 4개 이웃을 대각 방향으로 조밀하게 배치. desktop/mobile 허브 재캡처 및 Playwright 8개 재통과. 기존 DESIGN.md의 색/폰트 토큰은 변경 없이 비교 유지.
