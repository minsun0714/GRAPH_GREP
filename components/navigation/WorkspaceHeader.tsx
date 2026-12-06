'use client'
import Link from 'next/link'
import type { Ref } from 'react'
import Button from '@/components/ui/Button'
import ChatIcon from '@/components/chat/ChatIcon'
import { ErrorToast } from '@/components/ui/Toast'
import { useWorkspaceNavigation } from '@/hooks/useWorkspaceNavigation'
type WorkspaceHeaderProps = {
  name: string
  isSigningOut: boolean
  logoutError: string
  onLogout: () => Promise<void>
  onNavigate: () => void
  sidebarToggleRef?: Ref<HTMLButtonElement>
  sidebar?: {
    label: string
    controls: string
    desktopOnly?: boolean
    expanded: boolean
    onToggle: () => void
  }
}
export default function WorkspaceHeader({
  name,
  isSigningOut,
  logoutError,
  onLogout,
  onNavigate,
  sidebar,
  sidebarToggleRef,
}: WorkspaceHeaderProps) {
  const { pathname, chatHref } = useWorkspaceNavigation()
  const links = [
    {
      href: chatHref,
      label: '대화',
      active: pathname === '/chat' || pathname.startsWith('/chat/'),
    },
    {
      href: '/wiki',
      label: '내 위키',
      active: pathname === '/wiki' || pathname.startsWith('/wiki/'),
    },
    { href: '/graph', label: '전체 그래프', active: pathname === '/graph' },
  ]
  return (
    <header className="shrink-0 border-b border-[var(--gg-border)] bg-white">
      <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1">
        <div
          className={`flex min-h-16 shrink-0 items-center justify-between gap-4 px-4 ${sidebar?.expanded ? 'md:w-[var(--sidebar-width)] md:border-r md:border-[var(--gg-border)] md:bg-[var(--gg-ground)]' : ''} ${sidebar && !sidebar.expanded ? 'md:gap-4 md:pr-0 md:pl-0' : ''}`}
        >
          <Link
            href={chatHref}
            prefetch={false}
            onClick={onNavigate}
            aria-label="GraphGrep 대화로 이동"
            className={`inline-flex min-h-11 items-center text-xl font-bold tracking-tight ${sidebar && !sidebar.expanded ? 'md:order-2' : ''}`}
          >
            GraphGrep.
          </Link>
          {sidebar && (
            <button
              ref={sidebarToggleRef}
              type="button"
              aria-label={`${sidebar.label} 펼치기 또는 접기`}
              title={`${sidebar.label} ${sidebar.expanded ? '접기' : '펼치기'}`}
              aria-controls={sidebar.controls}
              aria-expanded={sidebar.expanded}
              onClick={sidebar.onToggle}
              className={`${sidebar.desktopOnly ? 'hidden md:flex' : 'flex'} size-11 shrink-0 items-center justify-center rounded-lg text-[var(--gg-muted)] hover:bg-[var(--gg-selection)] ${!sidebar.expanded ? 'md:order-1 md:h-16 md:w-14 md:rounded-none md:border-r md:border-[var(--gg-border)] md:bg-[var(--gg-ground)]' : ''}`}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <path d="M9 4v16" />
                <path d={sidebar.expanded ? 'm16 9-3 3 3 3' : 'm13 9 3 3-3 3'} />
              </svg>
            </button>
          )}
        </div>
        <nav
          aria-label="주요 메뉴"
          className="order-last flex w-full gap-1 px-4 pb-2 md:order-none md:w-auto md:px-0 md:pb-0"
        >
          {links.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              prefetch={false}
              scroll={false}
              onClick={onNavigate}
              aria-current={link.active ? 'page' : undefined}
              className={`flex min-h-11 flex-1 items-center justify-center rounded-lg px-4 text-sm font-semibold whitespace-nowrap md:flex-none ${link.active ? 'bg-[var(--gg-selection)] text-[var(--gg-accent)]' : 'text-[var(--gg-muted)] hover:bg-[var(--gg-ground)] hover:text-[var(--gg-text)]'}`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-1 pr-4">
          <span
            className="hidden max-w-32 truncate text-sm text-[var(--gg-muted)] sm:block"
            title={name}
          >
            {name}
          </span>
          <Button
            variant="quiet"
            disabled={isSigningOut}
            onClick={() => void onLogout()}
            title="로그아웃"
            aria-label={isSigningOut ? '로그아웃 중…' : '로그아웃'}
            className="min-h-11 px-3"
          >
            <ChatIcon name="logout" className="size-4" />
          </Button>
        </div>
      </div>
      <ErrorToast error={logoutError} />
    </header>
  )
}
