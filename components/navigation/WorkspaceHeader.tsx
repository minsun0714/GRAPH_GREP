'use client'
import Link from 'next/link'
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
}
export default function WorkspaceHeader({
  name,
  isSigningOut,
  logoutError,
  onLogout,
  onNavigate,
}: WorkspaceHeaderProps) {
  const { pathname, chatHref } = useWorkspaceNavigation()
  const links = [
    {
      href: chatHref,
      label: '대화',
      active: pathname === '/chat' || pathname.startsWith('/chat/'),
    },
    { href: '/graph', label: '전체 그래프', active: pathname === '/graph' },
    {
      href: '/wiki',
      label: '내 위키',
      active: pathname === '/wiki' || pathname.startsWith('/wiki/'),
    },
  ]
  return (
    <header className="shrink-0 border-b border-[var(--gg-border)] bg-white px-4 md:px-6">
      <div className="flex min-h-16 flex-wrap items-center gap-x-6 gap-y-1">
        <Link
          href={chatHref}
          prefetch={false}
          onClick={onNavigate}
          aria-label="GraphGrep 대화로 이동"
          className="inline-flex min-h-11 items-center text-xl font-bold tracking-tight"
        >
          GraphGrep.
        </Link>
        <nav
          aria-label="주요 메뉴"
          className="order-last flex w-full gap-1 pb-2 md:order-none md:w-auto md:pb-0"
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
        <div className="ml-auto flex min-w-0 items-center gap-1">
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
