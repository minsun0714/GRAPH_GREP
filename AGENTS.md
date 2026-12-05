## 프로젝트 개요

LLM 대화 → 기술 개념 지식 그래프 자동 시각화 서비스.
흐름: 사용자 질문 → AI 답변 스트리밍 → 키워드/관계 추출 → 그래프 갱신

## 기술 스택

Next.js 16.5.0 · React 19 · TypeScript · Tailwind CSS v4
Auth.js v5 (Google) · Neon Postgres · Prisma · Vercel AI SDK · ReactFlow

## 핵심 명령어

```bash
npm run dev              # 개발 서버
npm run build            # 빌드
npm run lint             # ESLint
npm run format           # Prettier
npx prisma migrate dev   # DB 마이그레이션
npx prisma studio        # DB GUI
```

## 코딩 규칙

- Server Component 기본, 필요할 때만 `'use client'`
- DB는 `lib/db.ts`, AI는 `lib/ai/provider.ts` 경유
- API route는 항상 인증 확인
- 세부 규칙 → `rules/` 참고

## 금지사항

- `node_modules/next/dist/docs/` 확인 전 Next.js 16 신규 API 사용
- `.env*` 커밋
- AI SDK 직접 호출 (`lib/ai/provider.ts` 우회)
