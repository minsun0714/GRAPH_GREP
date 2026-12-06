# GRAPH_GREP
LLM과의 대화를 요약하여 지식 그래프와 위키를 만들어주는 서비스

### 클라이언트 서버 상태 (TanStack Query)

- `lib/query/client.ts`: QueryClient 기본 정책과 query key. 조회는 15초 stale time,
  4xx는 자동 재시도하지 않으며 mutation은 자동 재시도하지 않습니다.
- `components/ui/QueryProvider.tsx`: 게스트 영역과 인증 영역에 독립된 캐시를 제공합니다.
  인증 영역은 사용자 ID를 key로 재생성하고 로그아웃 시 진행 중 조회와 캐시를 정리합니다.
- 세션 목록은 `useInfiniteQuery`, 그래프/개념/로그인 상태는 `useQuery`,
  이름 변경·삭제·추출 재시도는 `useMutation`으로 관리합니다.
  공유 개념 변경은 모든 그래프와 개념 상세를 invalidate합니다.
- `hooks/chat/queryAdapter.ts`: 채팅의 저장된 세션·메시지·generation·초안 조회를
  QueryClient로 중복 제거하고, 전송·취소를 mutation으로 실행합니다.
  SSE delta, 입력값, 멱등 키, 연결 복구 및 제목 갱신 스케줄은 ChatController가
  계속 담당합니다. 전송 실패를 Query가 자동 재전송하지 않습니다.
- 폼·모달·그래프 선택·탭별 초안 같은 UI 상태는 로컬 상태로 유지합니다.

관련 회귀 테스트: `npm test -- hooks lib/query`
