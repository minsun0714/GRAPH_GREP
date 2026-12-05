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

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
