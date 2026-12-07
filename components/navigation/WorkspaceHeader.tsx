'use client'
import Image from 'next/image'
import Link from 'next/link'
import type { Ref } from 'react'
import Button from '@/components/ui/Button'
import ChatIcon from '@/components/chat/ChatIcon'
import { ErrorToast } from '@/components/ui/Toast'
import { useWorkspaceNavigation } from '@/hooks/useWorkspaceNavigation'
const AVATAR_COLORS = [
  '#F44336',
  '#E91E63',
  '#9C27B0',
  '#3F51B5',
  '#2196F3',
  '#009688',
  '#4CAF50',
  '#FF9800',
  '#795548',
]
function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  return name[0]?.toUpperCase() ?? '?'
}
function getAvatarColor(name: string): string {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) & 0x7fffffff
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

type WorkspaceHeaderProps = {
  name: string
  image?: string
  isSigningOut: boolean
  logoutError: string
  onLogout: () => Promise<void>
  onNavigate: () => void
  mobileToggleRef?: Ref<HTMLButtonElement>
  sidebarToggleRef?: Ref<HTMLButtonElement>
  mobileSidebar?: {
    label: string
    controls: string
    expanded: boolean
    onToggle: () => void
  }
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
  image,
  isSigningOut,
  logoutError,
  onLogout,
  onNavigate,
  sidebar,
  sidebarToggleRef,
  mobileSidebar,
  mobileToggleRef,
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
    <header className="border-gg-border bg-gg-surface shrink-0 border-b">
      <div className="flex min-h-16 flex-nowrap items-center gap-x-1 md:gap-x-4">
        <div
          className={`flex min-h-16 shrink-0 items-center justify-between gap-1 px-2 md:gap-4 md:px-4 ${sidebar?.expanded ? 'md:border-gg-border md:bg-gg-ground md:w-[var(--sidebar-width)] md:border-r' : ''} ${sidebar && !sidebar.expanded ? 'md:gap-4 md:pr-0 md:pl-0' : ''}`}
        >
          {mobileSidebar && (
            <button
              type="button"
              ref={mobileToggleRef}
              aria-label={`${mobileSidebar.label} 열기 또는 닫기`}
              aria-controls={mobileSidebar.controls}
              aria-expanded={mobileSidebar.expanded}
              onClick={mobileSidebar.onToggle}
              className="text-gg-text hover:bg-gg-surface-raised flex size-11 shrink-0 items-center justify-center rounded-lg md:hidden"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          )}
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
              className={`${sidebar.desktopOnly ? 'hidden md:flex' : 'flex'} text-gg-muted hover:bg-gg-selection size-11 shrink-0 items-center justify-center rounded-lg ${!sidebar.expanded ? 'md:border-gg-border md:bg-gg-ground md:order-1 md:h-16 md:w-14 md:rounded-none md:border-r' : ''}`}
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
        <nav aria-label="주요 메뉴" className="hidden gap-1 md:flex">
          {links.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              prefetch={false}
              scroll={false}
              onClick={onNavigate}
              aria-current={link.active ? 'page' : undefined}
              className={`flex min-h-11 flex-1 items-center justify-center rounded-lg px-4 text-sm font-semibold whitespace-nowrap md:flex-none ${link.active ? 'bg-gg-selection text-gg-accent' : 'text-gg-muted hover:bg-gg-surface-raised hover:text-gg-text'}`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-1 pr-2 md:pr-4">
          {image ? (
            <Image
              src={image}
              alt={name}
              title={name}
              width={32}
              height={32}
              className="size-8 shrink-0 rounded-full object-cover"
            />
          ) : (
            <div
              style={{ backgroundColor: getAvatarColor(name) }}
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
              title={name}
              aria-label={name}
            >
              {getInitials(name)}
            </div>
          )}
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
