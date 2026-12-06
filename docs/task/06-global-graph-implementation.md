# ⑥ 전체 지식 그래프 구현·인계

## 범위와 확인한 차이

- 현재 schema의 Concept/ConceptAlias/ConceptRelation/SessionConcept를 그대로 사용한다. Prisma 변경·마이그레이션 추가 없음. 기존 마이그레이션 4개를 별도 테스트 DB에 적용했다.
- TRD의 Concept 중복 통합·위키 모델은 현재 구현과 다르다. 이름이 같더라도 다른 ID는 그대로 표시한다. schema의 canonicalName unique는 대소문자를 구분하므로 `React`/`react` 같은 중복 가능성이 있다. 테스트로 임의 병합하지 않는 것을 확인했으며 실제 사용자 데이터 중복 조사는 수행하지 않았다.
- Wiki 모델/생성/문단 선택은 구현하지 않았다. 그래프 추출 수명·재시도·정규화는 변경하지 않았다.
- 실제 진입점은 `components/chat/ChatWorkspace.tsx`의 학습 공간 사이드바에 추가했다. 전체 경로에서는 세션 그래프와 모바일 대화/그래프 탭을 표시하지 않는다.

## 변경 파일·API

- `app/(app)/graph/page.tsx`: 인증된 기존 layout 아래 Server Component 페이지.
- `app/api/graph/route.ts`, `lib/graph/globalGraph.ts`: 인증·Zod q 검증·전체 snapshot·엣지 통합·revision·no-store.
- `app/api/concepts/[id]/route.ts`: 기존 GET의 검증/오류/no-store 및 출처 사용자 격리 보강. 상세 조회 재사용.
- `components/graph/GlobalGraph.tsx`, `GlobalConceptPanel.tsx`: 검색/상태/그래프/설명/실제 출처 링크.
- `hooks/useGlobalGraph.ts`: 취소 가능한 검색·조회·상세 조회, 갱신/오류 복구, 시점/좌표 보존, 위키 callback.
- `hooks/graph/contracts.ts`, `apiAdapter.ts`: GlobalGraphAdapter, 선택적 sessionId 계약.
- `hooks/useGraphPresentation.ts`: 필터에서 돌아온 노드에 저장 좌표를 다시 사용. KnowledgeGraph/노드/엣지/GraphNavigation은 복제 없이 그대로 사용.
- `components/chat/ChatWorkspace.tsx`: 전체 그래프 링크·현재 위치·skip link·전체 화면 연결.
- `app/api/graph/route.test.ts`, `components/graph/GlobalGraph.spec.ts`: 실제 DB API 통합 및 브라우저 테스트.
- `docs/API_SPEC.md`: q/엣지 ID/revision/위키 경계 계약 기록.

## UI 판단

Operate 화면의 핵심 과업은 여러 대화의 개념을 찾고 연결/출처를 읽는 것. 기존 대화 목록 → 전체 그래프 → 검색/노드 선택 → 출처 대화 흐름을 유지한다.

화면 순서: 기존 헤더 → 검색(이름/별칭을 명시)·새로고침 → 결과 수/오류 안내 → 그래프와 선택 상세. 모바일에서는 상세를 아래에 두고 독립적으로 스크롤한다. 검색 결과 없음과 첫 사용 빈 상태, 오류를 구분한다. 새 검색/선택/갱신은 화면 맞춤을 호출하지 않으며 사용자가 직접 화면 맞춤을 선택할 수 있다.

- 검색 입력/결과 예측 가능성: [송금할 때 은행 이름을 꼭 입력해야 할까요?](https://toss.tech/article/toss-money-transfer-bank-recommendation).
- 에러와 복구 동작을 같은 자리에: [좋은 에러 메시지를 만드는 6가지 원칙](https://toss.tech/article/how-to-write-error-message).
- 네이티브 버튼/링크 역할과 읽기 순서: [시각장애인에게 ‘읽는 순서’가 왜 중요할까?](https://toss.tech/article/voiceover_usability).
- 시각 스타일 §1–10의 의미 색상·정보 계층·큰 글자/스크롤 점검을 적용. 정확한 그래프 배치·너비·색·여백 수치는 **아티클에 근거 없음**인 기존 DESIGN.md v0.1 및 제품 컴포넌트를 재사용한다. Pretendard와 디자인 토큰은 변경하지 않는다.

## 실행

기존 환경변수: `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AUTH_SECRET`. 로컬 프록시/테스트 환경에서는 `AUTH_TRUST_HOST=true`. 전체 그래프 조회에는 AI API 키가 필요 없다.

```sh
npx prisma generate
npx prisma migrate deploy  # 별도 테스트 DB에 기존 마이그레이션 적용
npm run dev -- --port 3106
# 로그인 후 /graph 또는 사이드바 전체 그래프
npx vitest run app/api/graph/route.test.ts
GRAPH_TEST_URL=http://localhost:3106 npx playwright test components/graph/GlobalGraph.spec.ts --workers=1
GRAPH_TEST_URL=http://localhost:3106 npx playwright test components/graph/SessionGraph.spec.ts --workers=1
npm run lint
npx tsc --noEmit
npm run build
```

테스트는 생성한 사용자만 제거한다. 반드시 별도 테스트 DB로 실행한다. Playwright는 설치된 Chrome(channel: chrome)을 사용하며 실행 중인 서버와 테스트 프로세스가 같은 DB를 사용해야 한다. 인증 우회 경로나 테스트용 로그인 코드를 실제 앱에 추가하지 않았다.

## 검증 결과

- **실제 PostgreSQL**: Docker PostgreSQL 16, 별도 로컬 DB. Neon 운영 DB는 사용하지 않았다. Vitest 전체 **16 files / 118 tests 통과**(신규 global route 11 tests 포함). route 테스트는 Auth.js만 mock하며 DB는 mock하지 않는다. AI를 호출하는 기존 테스트는 기존 provider mock 사용.
- **전체 그래프 Playwright: 6/6 통과** (실제 연동 4개, 장애/지연 주입 2개).
- **실제 브라우저/API**: 실제 Auth.js DB 세션 쿠키를 테스트 DB에 발급. 전체 그래프의 다중 세션·검색·선택·pan/zoom·시점 유지·새로고침·출처 이동·모바일·개념/세션 삭제·빈 상태 및 300노드 성능 테스트 통과. Google OAuth 화면이나 AI 추출 자체는 이번 테스트에서 실행하지 않았다.
- **mock 검증**: 초기 로딩/지연 검색 취소/오류/재시도/만료 안내/상세 재시도만 Playwright route interception으로 장애를 주입. 정상 복구 후에는 실제 API로 돌아간다. 이를 실제 장애/Google 로그인 검증으로 간주하지 않는다.
- **기존 세션 그래프**: Playwright 8개 중 7개 통과. `hidden document stops active polling and visible immediately refreshes; read errors retain graph`의 1.5초 복귀 갱신 assertion 실패. 수정한 공통 `ChatWorkspace`/`useGraphPresentation`을 HEAD 원본으로 임시 복원한 비교 실행에서도 동일 실패. 테스트 timeout이나 기존 polling 구현을 변경하지 않았다. API/DB 세션 그래프 조회·개념 수정/삭제 테스트는 통과.
- **정적 검증**: `npm run lint`, `npx tsc --noEmit`, `npm run build`, `git diff --check` 통과. Cache Components의 제어용 예외는 로컬 Next 문서 확인 후 `unstable_rethrow`로 보존하여 build 로그에 잘못된 서버 오류가 남지 않게 했다.
- **시각 검증**: Chrome 1440×1000, 390×844 스크린샷 직접 확인. Pretendard/토큰/공통 그래프 재사용, 모바일 가로 넘침 없음, 상세 스크롤/키보드 선택/사이드바 Escape 복귀 확인. Impeccable detector 결과 `[]`.
- **측정**: 로컬 Next dev + Docker PostgreSQL + 설치된 Chrome, 1440×1000, 300노드/300표시 관계 synthetic fixture. 최종 warm 실행에서 페이지 진입→노드 렌더 **882ms**, 검색 입력→결과 **1084ms**(250ms debounce 포함), 키보드 선택→상세 제목 **45ms**. 빌드 병행 이전 실행은 렌더 1890ms/검색 1121ms/선택 53ms. 단일 로컬 측정이며 운영 성능/SLA가 아니다. 일부 데이터만 반환하지 않았다. 300노드는 기존 배치에서 긴 그래프가 되어 검색 후 명시적 화면 맞춤이 유용하다. 대규모 가독성 개선은 별도 측정/설계 대상이다.
- 스크린샷/비교 실행 산출물: `/tmp/graphgrep-global-artifacts/`, `/tmp/graphgrep-baseline-results/`. 재실행 시 Playwright 기본 `test-results/`에도 생성된다.

## 위키 병합 후 통합 검증/남은 작업

1. `lib/graph/globalGraph.ts`에서 실제 WikiTarget resolver를 사용한다. 전역 선택에는 현재 세션을 만들지 않는다. target은 revision hash 이전에 주입한다.
2. `GlobalGraph.onOpenWiki`를 실제 reader/navigation adapter에 연결한다. 기본 선택 `{conceptId,wikiTarget}` / 출처별 `{conceptId,sessionId,wikiTarget}`. 위키 문단 결정은 위키 측이 담당한다.
3. 위키 생성·변경·삭제 후 graph refresh를 연결하고 target 변경에 따라 revision이 변하는지 검증한다. 위키 삭제 후에도 개념과 관계가 남아야 한다.
4. 실제 위키 기본 섹션/특정 출처 섹션 이동은 아직 검증하지 않았다. 가짜 위키·비활성 이동 버튼 없음.
5. 전체 그래프 API는 완전한 snapshot이다. 더 큰 규모의 운영 측정 후 필요하면 부분 로딩/클러스터링 계약을 별도 제안한다. 현재는 임의 제한 없음.
6. 외부 탭의 변경은 화면 복귀/수동 새로고침으로 반영한다. 전체 graph에는 extraction 상태가 없으며 백그라운드 추출 완료 push 알림은 별도 연동 대상이다.

## 위키 통합 후속

2026-12-06 위키 브랜치 통합으로 실제 target resolver·reader·변경 invalidation을 연결했다. 위의 Wiki 미연동 설명은 최초 전체 그래프 구현 시점의 기록이며, 현재 계약과 검증 결과는 [전체 그래프–위키 통합 인계](06-global-graph-wiki-integration.md)를 따른다.
