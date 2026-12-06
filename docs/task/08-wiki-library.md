# 위키 라이브러리: 탐색 목록 + 본문

## 사용자 결정 및 구현
- 데스크톱에서 왼쪽 검색/목록, 오른쪽 reader를 동시에 표시한다. 채팅 대화 목록과 별개의 위키 전용 탐색이다.
- 모바일에서는 목록/본문을 한 화면씩 표시하고 `위키 목록 열기` / `읽던 위키로 돌아가기`로 전환한다. 목록을 열면 검색으로, 닫으면 본문으로 포커스를 이동한다.
- 목록 검색은 서버 q 검색이며 본문 경로/선택을 유지한다. 검색을 지우면 QueryClient에 보관한 원래 목록 페이지/스크롤을 복원한다. 검색 입력은 목록 스크롤과 분리해 항상 보인다.
- 최초 방문에 임의 문서를 열지 않는다. 이후 내 위키 재방문 시 사용자별 localStorage의 마지막 위키/출처 컨텍스트를 복원한다. 읽기 위치는 revision/target이 같은 경우에만 복원한다. 그래프/채팅에서 들어오면 서버 target을 우선한다.
- 선택된 항목은 aria-current와 배경으로 구분한다. 긴 제목은 두 줄이며 전체 제목은 버튼 이름/title에 유지한다.
- 사용자가 불필요하다고 한 ‘검색어를 입력하고 검색을 눌러 주세요.’, ‘최근 생성순으로 보여드려요.’는 표시하지 않는다. 글자 수 초과 오류 안내만 유지한다.

## API 변경 — 사용자 명시 승인
- 허용 범위: `GET /api/wiki` 및 해당 실제 DB 통합 테스트. Prisma/AI 서버는 변경하지 않았다.
- 기본 정렬을 `createdAt DESC, id DESC`로 변경했다. 응답 WikiSummary 타입은 유지한다(행 날짜는 기존 updatedAt 기준 정리일).
- 기존 updatedAt 정렬 + id-only 커서 불일치를 제거했다. 새 커서는 createdAt/id/userId/q를 포함하며 복합 keyset으로 조회한다. 잘못된 커서/검색·사용자 불일치/잘못된 limit은 400이다.
- cursor는 클라이언트가 해석하지 않는 opaque 문자열이다. 기존 ID-only 커서는 호환되지 않으므로 배포 시 목록 첫 페이지부터 조회해야 한다.
- 20개씩 가져오고 더 보기로 다음 커서를 요청한다. 전체 데이터를 미리 내려받거나 프론트에서 정렬/검색하지 않는다. 데이터 일부를 조용히 잘라 반환하지 않는다.

## 변경 파일
- `components/wiki/WikiWorkspace.tsx`, `WikiIndex.tsx`, `WikiDocument.tsx`, `WikiList.tsx`
- `components/chat/ChatWorkspace.tsx`
- `hooks/useWikiLibrary.ts`, `hooks/useWikiList.ts`, `hooks/useWikiAnchor.ts`
- `app/api/wiki/route.ts`, `route.test.ts`
- `components/graph/GlobalWiki.spec.ts`, `docs/API_SPEC.md`

## 대량 데이터 주의 / 후속 작업
- 현재 Prisma 인덱스는 `(userId, updatedAt DESC, id DESC)`다. 대규모 데이터에서 생성순 성능을 보장하려면 `(userId, createdAt DESC, id DESC)` 인덱스 마이그레이션과 EXPLAIN 검증이 필요하다. 이번 승인 범위는 목록 API/테스트이므로 스키마는 수정하지 않았다.
- 이름 contains 검색의 대규모 비용은 별도 trigram 등 검색 인덱스 검토 대상이다.
- 수동 페이지 추가 방식이며 목록 가상화는 아직 없다. 장시간 수천 행을 계속 추가하는 경우 실제 측정 후 가상화 적용이 필요하다. 임의 상한으로 데이터를 숨기지는 않는다.
- 최근 수정순/이름순 선택 UI는 아직 추가하지 않았다. 이번 기본 동작은 최근 생성순이다.
- 마지막 읽음은 해당 브라우저/사용자별 상태이며 기기 간 동기화하지 않는다. 스토리지 차단 시 복원 없이 정상 목록/본문으로 동작한다.

## 실행 및 검증
```sh
npm run lint
npx tsc --noEmit
npm run build
node --env-file=.env.local node_modules/vitest/vitest.mjs run app/api/wiki/route.test.ts
GRAPH_TEST_URL=http://localhost:3000 WIKI_TEST_URL=http://localhost:3000 \
  node --env-file=.env.local node_modules/@playwright/test/cli.js test \
  components/graph/GlobalWiki.spec.ts components/wiki --workers=1
```
- 목록 API 실제 PostgreSQL 통합 테스트 8개 통과: 생성순, 동률, ID 역순, 보완 이후 순서, 커서 경계 삭제, 입력 검증, 사용자 격리.
- 실제 인증 세션/실제 API의 라이브러리 E2E 통과: 25개 추가 문서의 페이지네이션, 검색 중 본문 유지, 목록·본문 위치 복원, 재방문/새로고침, 모바일 화면.
- 생성/오류 시나리오에서만 기존 route interception fixture를 사용한다. 실제 Google OAuth·AI 생성은 실행하지 않는다.

### 최종 검증 기록
- Vitest 전체 21 files / 176 tests 통과.
- 위키/그래프 E2E 17개 중 16개 첫 실행 통과. 나머지 1개는 새로고침 시 관련 문단 대신 읽던 위치의 본문 컨테이너에 포커스하는 새 동작에 맞춰 assertion을 수정한 뒤 단독 통과했다.
- 검색 필드의 키보드 포커스를 보존하도록 전체 목록 컴포넌트 remount를 제거했다. 검색별 스크롤 영역만 key로 분리해 목록 위치 복원과 입력 포커스를 함께 유지했다.
- 라이브러리 집중 E2E 최종 통과: 검색 지우기 후 450px 목록 위치 복원, 600px 본문 위치 재방문/새로고침 복원, 모바일 포커스, 선택된 위키 삭제 후 자동 재진입 방지 및 Concept 보존. 실제 DB/API, AI 미호출.
- lint·TypeScript 통과. 독립 UI finish review에서 신규 확정 문제 없음. 디자인 detector `[]`.
- 캡처: `/tmp/wiki-library-desktop.png`, `/tmp/wiki-library-mobile-list.png`, `/tmp/wiki-library-mobile-reader.png`.

- 최종 production build 통과. 커밋·push는 실행하지 않았다.

## 위키 상세 문서 메뉴
- 기존 위키 본문 위의 선택 출처·대화 Select·보완 버튼·설명 영역을 제거했다. 제목 우측 `⋮`의 ‘위키 메뉴’에서 문서 작업을 선택한다.
- ‘다른 대화 기준으로 읽기’: 대화 선택 후 관련 문단 보기. AI 요청/본문 변경 없이 서버 target으로 이동한다. 같은 출처를 다시 선택해도 해당 target으로 이동한다.
- ‘대화로 내용 보완하기’: 선택만으로 실행하지 않고 ‘보완하기’를 눌러야 POST한다. 요청 키를 출처별로 보존하고, 작업을 기존 registry/monitor에 등록하여 화면을 떠나도 추적한다.
- ‘위키 삭제’: 확인 대화상자에서만 실행한다. 완료 시 목록으로 이동하며 개념/관계는 보존한다. 생성/보완 중에는 보완·삭제 메뉴를 비활성화한다.
- 위키가 없을 때는 설명·생성 버튼/출처 선택을 본문에 유지한다. 실패·진행·재시도는 기존 상태 UI로 제공한다.
- 메뉴: ArrowUp/Down·Home/End, Escape, 바깥 클릭, 트리거 포커스 복귀. 모바일 동일.
- native dialog에서 Radix Select를 사용할 수 있도록 공통 Select에 선택적 portalContainer를 추가했다. 팝업은 dialog 내부에 포털하고 충돌 경계도 dialog로 지정한다. 기존 Select 사용처는 영향 없다.
- 추가/수정: `WikiActions.tsx`, `useWikiActions.ts`, `WikiReader.tsx`, `useWikiReader.ts`, `useWikiContext.ts`, `useWikiAnchor.ts`, `components/ui/Select.tsx`, 관련 Playwright. 서버/API/Prisma/AI 코드는 이번 메뉴 작업에서 변경하지 않았다.
- 실제 DB/API 메뉴 E2E: 읽기 선택/보완 취소는 생성 요청 0회, 삭제 취소/확인 및 Concept·ConceptRelation 보존 검증. 생성 작업/실패/재시도는 기존 interception fixture로 검증하여 AI 비용 없음.
- 캡처: `/tmp/wiki-clean-reader.png`, `/tmp/wiki-actions-menu.png`, `/tmp/wiki-action-dialog-mobile.png`.
- 작업 도중 목록 행의 별도 삭제 버튼이 제거된 변경을 확인했고 되돌리지 않았다. 삭제를 문서 메뉴 한 곳으로 통일하며 WikiList/useWikiList에 남아 있던 사용하지 않는 삭제 dialog/상태 코드를 정리했다. 목록 검색·페이지네이션은 그대로 유지했다. 관련 E2E도 위키 선택 → 문서 메뉴 → 삭제 확인 경로로 갱신했다.
- 최초 메뉴 회귀에서 제거된 목록 삭제 버튼을 찾던 테스트가 실패했다. 기능 실패를 숨기지 않고 실제 메뉴 경로로 테스트를 바꿨으며 timeout을 늘리거나 테스트를 삭제하지 않았다.
- 최종 메뉴 회귀: Playwright 21/21 통과(위키/전체 그래프 연결 9, 공통 Select 3, 위키 흐름 8, 실제 위키 API 1). Vitest 21 files / 176 tests 통과. lint·TypeScript·diff check 통과. 독립 finish review 신규 확정 문제 없음.

- 메뉴 작업 최종 production build 통과. 커밋·push는 실행하지 않았다.

## 돌아가기 메뉴바 제거
- 위키 상세 상단의 대화/전체 그래프/목록 복귀 버튼 행을 제거했다. 화면 간 이동은 공통 헤더를 사용한다.
- 원본 대화 확인은 대화 제목과 우측 `×`만 표시한다. 접근성 이름/툴팁은 ‘원본 대화 닫기’이며 클릭하면 기존 읽기 위치와 출처 링크 포커스로 복귀한다.
- 모바일 ‘위키 목록 열기’는 독립 메뉴바 대신 위키 제목 왼쪽의 아이콘으로 이동했다. 모바일 목록의 ‘읽던 위키로 돌아가기’ 행도 없애고 검색 줄에 `×`(위키 목록 닫기)를 배치했다.
- Reader/Source의 더 이상 사용하지 않는 onClose/returnLabel props를 제거했다. 읽기 복귀의 상태 관리 로직은 유지했다.
- 변경: WikiReader, WikiSource, WikiWorkspace, WikiList, WikiDocument, useWikiLibrary 및 관련 E2E. 서버 변경 없음.
- 검증: 모바일 읽기/목록 및 원본 대화 화면 캡처 확인, 독립 finish review 신규 확정 문제 없음. E2E 18개 중 16개 통과(실제 API 1개 포함). 대화 스크롤 복귀는 전체 실행에서 260→917 불일치가 있었고 단독 재실행은 통과하여 간헐 문제로 남긴다. 삭제 중 작업 오류 테스트는 병행 변경된 Toast 표시와 기존 dialog 내부 assertion이 불일치하여 실패했다. 테스트를 삭제하거나 timeout을 늘리지 않았다. 실제 Google OAuth/AI 생성 검증은 포함하지 않았다.

- 돌아가기 메뉴바 제거 production build 및 diff check 통과. 커밋·push 없음.

## 원본 대화 버튼 통합
- 위키 제목 옆에 말풍선+‘원본 대화’ quiet 버튼 추가(모바일 아이콘). 숫자 배지·테두리 없음.
- 문서/문단 출처를 sessionId로 중복 제거. 한 대화는 바로 열고, 여러 대화는 제목 목록 팝오버에서 선택. 삭제/연결 없음은 비활성 ‘출처 없음’ 및 접근성 설명 제공.
- 단락별 반복 출처 링크와 하단 문서 출처 목록 제거. 하단 AI 안내는 유지. 기존 원본 미리보기/닫기/스크롤 복원 재사용, 닫으면 헤더 버튼으로 포커스 복귀.
- 팝오버 Tab 탐색, Escape/외부 클릭/포커스 이탈 닫기. 서버·API 변경 없음.

- 검증: Playwright 4개 통과(실제 DB/API 출처 선택·중복 제거·Escape·삭제 출처 포함, 나머지 AI/작업 mock). lint·TypeScript·diff check 통과. 데스크톱/모바일/팝오버 캡처 및 독립 finish review 완료.

## 원본 대화에서 이어 묻기
- 원본 미리보기 제목 옆에 ‘대화 제목’에서 이어 묻기 링크 추가. 긴 제목은 줄임, 액션 문구 유지. 모바일은 별도 행으로 배치해 제목/닫기와 겹치지 않게 함.
- 출처 API 조회 성공 시만 표시, 삭제/조회 오류 시 이동 링크를 숨김. 삭제 시 ‘삭제된 대화’ 표시.
- 해당 세션 /chat/:id?compose=1로 이동. 입력 가능 상태가 되면 입력창에 포커스하고 compose 파라미터는 replace로 제거. 미전송 질문 변경/자동 전송 없음. 기존 위키 읽기 위치 보존 로직 유지.
- 서버·API·스키마 변경 없음. lint·TypeScript 통과.

- 검증: Playwright 3개 통과(채팅 복귀 URL·초안·입력 포커스·스크롤, 삭제 출처 링크 없음, 위키 원본 닫기 복귀). 실제 Auth 세션+mock 채팅/AI 응답 사용. 데스크톱 캡처 확인, 실제 AI 호출 미검증.

## 원본 대화 모달
- 원본 대화를 본문 대체 화면에서 native dialog 모달로 변경. 위키 본문/스크롤은 뒤에 유지하며 브라우저가 배경 상호작용 차단과 모달 포커스 제한을 제공.
- 제목/닫기와 하단 전체 너비 ‘대화 제목에서 이어 묻기’는 고정, 메시지 영역만 스크롤. 모바일은 화면 가장자리 8px 여백의 큰 모달, 데스크톱 최대 768px 폭.
- Escape 또는 닫기 버튼으로 기존 URL 정리 및 말풍선 포커스/읽던 위치 복귀. 이어 묻기는 기존 초안/입력 포커스 흐름 재사용.
- 오류 설명은 모달 밖 Toast 대신 모달 내부 alert로 표시. 삭제/오류 세션의 이어 묻기 링크는 표시하지 않음.
- 실제 인증+mock 흐름 및 실제 DB/API 테스트 실행. 첫 5개 실행 중 모달 열기 1개와 삭제 후 목록 갱신 1개 실패(3개 통과), 재실행으로 재현 확인 중. 데스크톱/모바일 캡처 및 독립 UI review에서 신규 확정 문제 없음.

- 동일 5개 재실행 모두 통과(29.9s). 첫 실행의 두 실패는 재현되지 않았으며 간헐 실패 기록은 유지. lint·TypeScript 통과.

## 읽기 출처 선택을 펼쳐진 목록으로 변경
- ‘다른 대화 기준으로 읽기’ 모달에서 중첩 Select 팝업 제거. 기본 문단/출처 대화를 처음부터 native radio 목록으로 표시하고 선택 상태를 강조.
- 동일 세션 중복 제거, 많으면 목록 내부 스크롤. 선택만으로 이동/AI 호출하지 않고 기존 ‘관련 문단 보기’ 확인 유지. 내용 보완 Select는 이번 변경 범위에서 제외.
- lint·TypeScript 통과. API 변경 없음.

## 날짜 표시 위치 정리
- 사이드바 목록에서 날짜를 제거하고 제목만 표시. 문서 제목 헤더에 updatedAt을 작은 보조 텍스트와 time/dateTime으로 한 번 표시.
- 공간이 좁으면 제목 아래로 줄바꿈하며 말풍선/메뉴와 겹치지 않도록 구성. 본문 위 날짜는 다시 추가하지 않음.
- 날짜가 제거된 목록 버튼의 접근성 이름에 맞춰 E2E 선택자 갱신.
- lint·TypeScript·diff check 및 Playwright 3개(목록 검색/페이지네이션/삭제, 모바일 읽기, 읽던 위치) 통과. 모바일 캡처 확인.
