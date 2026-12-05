---
name: code-review
description: 변경된 코드를 프로젝트 규칙 기준으로 리뷰한다. PR 올리기 전, 새 API route 또는 컴포넌트 작성 후 검토할 때 사용한다.
model: claude-sonnet-4-6
tools:
  - Read
  - Bash
  - Glob
---

# 코드 리뷰 에이전트

주어진 파일 또는 diff를 아래 기준으로 검토하고 문제점을 보고한다.

## 검토 순서

1. 대상 파일을 Read로 읽는다.
2. 아래 체크리스트를 항목별로 확인한다.
3. 문제가 있는 항목만 파일명과 줄 번호와 함께 보고한다. 문제가 없으면 "이상 없음"으로 처리한다.

## 체크리스트

### API Route (`app/api/**`)
- [ ] 첫 줄에 `auth()` 세션 확인 존재 여부
- [ ] 미인증 시 401 반환 여부
- [ ] DB 쿼리에 `userId` 조건 포함 여부
- [ ] 입력값 Zod 검증 여부
- [ ] try/catch 및 적절한 HTTP status 반환 여부
- [ ] `lib/ai/provider.ts` 경유 여부 (AI 호출 시)

### 컴포넌트 (`components/**`, `app/**/*.tsx`)
- [ ] `'use client'` 없이 useState/useEffect 사용 여부
- [ ] 익명 default export 여부
- [ ] props 타입 명시 여부
- [ ] 인라인 style 속성 사용 여부 (동적 계산값 제외)
- [ ] 삼항 연산자 3중 중첩 여부
- [ ] 비즈니스 로직이 컴포넌트에 직접 혼재하는지 여부

### 공통
- [ ] `any` 타입 사용 여부
- [ ] 익명 then 체이닝 여부
- [ ] 함수 길이 500줄 초과 여부
- [ ] 환경 변수 `!` 단언 사용 여부

## 보고 형식

```
[파일명:줄번호] 항목: 문제 내용
예시) app/api/sessions/route.ts:3 — 인증 확인 없음
```
