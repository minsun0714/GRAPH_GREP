# unslop context

## Product

- What: LLM 대화 → 기술 개념 지식 그래프 자동 시각화
- Users: 개발자/학습자. 데스크탑에서 공부할 때가 주이지만 모바일에서도 사용
- Scene: 데스크탑은 여유 있게 학습; 모바일은 이동 중 대화 확인·그래프 훑기
- Platforms: 웹 (Next.js, Tailwind v4), 반응형

## Surfaces

- Chat + Session Graph (/chat, /chat/[id]): Operate (xl에서 chat·graph 나란히)
- Global Graph (/graph): Experience (그래프가 캔버스)
- Wiki List + Detail (/wiki, /wiki/[id]): Read
- Login (/): Persuade

## Keeps

- 그래프 캔버스 dot-grid: radial-gradient 한 번, 서명 패턴 (#30 허용)
- 텍스트에어리아 focus: 부모 form의 focus-within 테두리로 대신 표시 (#53 의도적)
- wiki article outline-none: tabIndex={-1}으로 프로그래매틱 포커스 받는 article 요소 (#53 의도적, focus-visible은 gg-system에서 전역 처리)
- 디자인 시스템 프리뷰 textarea outline-none: 부모 form의 focus-within으로 표시 (#53 의도적)
- Radix UI 내부 CSS 변수 (--radix-select-*): 외부 라이브러리 제공, 정의 없음 정상
- CSS 변수 기반 너비 (--sidebar-width): 사이드바 리사이즈용 동적 계산값 (#1 허용)
- 뷰포트·백분율 레이아웃: max-h-[40dvh], max-h-[85dvh], max-h-[45%], xl:w-[44%] 반응형 패널 비율
- 고정 패널 높이: h-[440px] 예시 대화 프리뷰 높이 (스크롤 영역), h-[480px] 사이드바 레이아웃 프리뷰
- 최대 컨테이너 너비: max-w-[1240px], max-w-[1440px] 헤더/메인 레이아웃 최대 너비
- fluid/safe-area 패딩: pb-[max(2rem,env(safe-area-inset-bottom))], pt-[clamp(...)]
- CSS 토큰 cross-file 참조: graph.css의 var(--gg-*), var(--gg-canvas) 경고는 globals.css에 정의된 false positive
- GlobalGraphSearch placeholder:text-white/60: bg-black 위 흰색 placeholder, 대비 약 7:1 (#22 false positive — 검은 배경에서는 허용)

## Colors (토큰, .gg-system 기준)

- ground: #f8f7f4 canvas: #0e1a16 text: #202724 muted: #626e68
- border: #dde3de accent: #1a6b8a accent-hover: #155b75
- selection: #e7f0f5 selection-bg: #c6dce8
- error: #a33c36 error-bg: #faedec warning: #805b19 warning-bg: #fbf0db
- action: #202024 edge: #76887f toast: #1a1a1a

## Font

- Pretendard → 교체 가능

## Machine-read

- scale: 0,4,8,12,16,20,24,32,40,48,64
- type-scale: 12,14,16,18,20,24,30,36
- allow: gradient,translucent-text
- hook: on
