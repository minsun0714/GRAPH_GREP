# GraphGrep Design System

상태: `/design-system`은 v0.2 검토용 시안. 홈·로그인 등 제품 화면은 v0.1을 유지한다. 확정된 브랜드가 아니다.

## v0.2 — Modern workspace (검토 페이지 한정)

회녹색 배경 대신 중성 회색과 흰색, 선명한 텍스트로 구성한다. 행동과 선택의 색을 분리한다. `.gg-system.gg-modern` 내부에만 적용하며 공통 Button은 변경하지 않는다.

| 역할       | 토큰              | 값      |
| ---------- | ----------------- | ------- |
| 배경       | --gg-ground       | #FAFAFA |
| 본문       | --gg-text         | #18181B |
| 보조       | --gg-muted        | #61616B |
| 경계       | --gg-border       | #E4E4E7 |
| 주요 행동  | --gg-action       | #202024 |
| 행동 hover | --gg-action-hover | #38383F |
| 선택·연결  | --gg-accent       | #087F73 |
| 선택 배경  | --gg-selection    | #EDF8F5 |
| 그래프 선  | --gg-edge         | #B8B8C0 |

- 제목은 500 weight로 낮추고 본문은 기존 Pretendard를 유지한다.
- 버튼은 6px, 입력과 그래프 프레임은 8px, 작업 프레임은 12px 라운드다. 알약 모양은 사용하지 않는다.
- primary 버튼은 차콜, 그래프 선택과 키보드 포커스는 청록이다. 경고·오류는 독립 의미 토큰으로 구분한다.
- 정확한 색·크기·배치는 **아티클에 근거 없음**인 자체 설계안이다. 제품 전체 적용은 별도 확인 후 진행한다.

## v0.1 — 현재 제품 화면

## 사용 장면

개발자가 데스크톱에서 기술 설명과 코드를 오래 읽으며 개념 관계를 탐색한다. 라이트 테마를 먼저 검토하고, 다크 테마는 별도로 설계한다. 화면 목적은 Operate/Read이며 콘텐츠를 충분히 읽을 수 있는 밀도를 우선한다.

## 색상

| 토큰              | 값      | 역할             |
| ----------------- | ------- | ---------------- |
| --gg-ground       | #F7F8F6 | 작업 배경        |
| --gg-text         | #202724 | 본문             |
| --gg-muted        | #626E68 | 보조 설명        |
| --gg-border       | #DDE3DE | 경계             |
| --gg-accent       | #147D70 | 주요 행동과 선택 |
| --gg-accent-hover | #10665C | 주요 행동 hover  |
| --gg-selection    | #E7F3EF | 선택된 설명      |

표면은 흰색. 오류는 #A33C36 / #FAEDEC, 진행 안내는 #805B19 / #FBF0DB를 사용한다. 상태는 문구를 함께 제공한다.

## 타이포그래피와 간격

Pretendard v1.3.9 가변 웹폰트를 사용한다. 글꼴과 OFL 라이선스를 `public/fonts/`에 함께 보관하고 자체 호스팅한다. `font-display: swap`으로 로딩 중에도 본문을 읽을 수 있게 한다. 페이지 제목 40px(모바일 30px), 섹션 24px, 문서 제목 20px, 본문 15–16px / 28px, 보조 12–14px. 고정폭은 코드와 색상값에만 사용한다.

간격은 4px 단위로 구성한다. 관련 요소 8–12px, 블록 내부 24–32px, 섹션 사이 48–64px. 버튼 radius 8px, 입력·그래프 12px, 작업 프레임 16px. 일반 표면은 테두리로 구분하고 모달만 그림자를 사용한다.

## 컴포넌트와 동작

- `components/ui/Button.tsx`: primary / secondary / quiet, disabled, hover, focus.
- 입력창: 명시적 접근성 이름, 빈 질문 전송 방지, focus-within 경계.
- 그래프: 디자인 시스템·비로그인 예시는 SVG와 버튼을 유지한다. 로그인한 학습 공간의 세션 그래프는 `components/graph/KnowledgeGraph.tsx`의 ReactFlow로 구현하며 확대·축소·이동·선택을 제공한다. 새 개념 추가 시 기존 좌표와 사용자의 화면 위치를 유지하고, 화면 맞춤은 최초 표시 또는 명시적인 사용자 요청에만 수행한다.
- 대표 동작: 노드의 선택 색과 위키 문단 강조를 연결한다. 다른 개념을 선택하면 내용이 바뀌며 대화로 돌아갈 수 있다.
- 인증 안내: native dialog, Escape 및 닫기로 복귀. 실제 인증은 연결하지 않았음을 알린다.
- 문서 등장: 180ms, 작은 위치 변화. reduced-motion에서는 생략한다.

## 반응형과 접근성

1024px 미만에서는 대화와 그래프 예시를 세로로 배치한다. 이는 디자인 시스템 검토 페이지의 배치이며 실제 제품의 모바일 화면 전환은 SCREEN_SPEC.md를 따른다. 팔레트는 6→3→2열로 변경한다. 키보드 포커스, selection, caret와 placeholder를 테마에 맞춘다.

## 근거와 한계

토스 스킬의 의미 기반 색상, 콘텐츠 위계, 예측 가능한 문구, 피드백 목적의 모션을 참고했다. 정확한 색·크기·서체·배치는 **아티클에 근거 없음**인 자체 설계 제안이다.

- [컬러 시스템 업데이트](https://toss.tech/article/tds-color-system-update)
- [독이 되는 레퍼런스 활용법](https://toss.tech/article/bad-reference-uses)
- [토스의 8가지 라이팅 원칙](https://toss.tech/article/8-writing-principles-of-toss)
- [인터랙션, 꼭 넣어야 해요?](https://toss.tech/article/interaction)

예시 대화는 합성 콘텐츠다. 페이지는 디자인 검토용이며 로그인, 저장, AI 답변, 자동 추출을 수행하지 않는다.
