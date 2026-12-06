import Link from 'next/link'
import type { ReactNode } from 'react'
type GlobalGraphShellProps = { children: ReactNode }
export default function GlobalGraphShell({ children }: GlobalGraphShellProps) {
  return (
    <div className="gg-system flex h-dvh min-h-0 flex-col bg-white text-[var(--gg-text)]">
      <a
        href="#global-graph"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-4"
      >
        그래프로 바로 가기
      </a>
      <header className="flex min-h-18 shrink-0 flex-wrap items-center gap-3 border-b border-[var(--gg-border)] px-4 py-3 md:px-8">
        <Link
          href="/chat"
          prefetch={false}
          className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-[var(--gg-muted)] hover:bg-[var(--gg-ground)]"
        >
          대화로
        </Link>
        <h1 className="min-w-0 flex-1 text-lg font-semibold">전체 지식 그래프</h1>
        <Link
          href="/wiki"
          prefetch={false}
          className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-[var(--gg-accent)] hover:bg-[var(--gg-ground)]"
        >
          내 위키
        </Link>
      </header>
      {children}
    </div>
  )
}
