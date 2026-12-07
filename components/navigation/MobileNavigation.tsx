'use client'
import Link from 'next/link'
import { useWorkspaceNavigation } from '@/hooks/useWorkspaceNavigation'

export default function MobileNavigation({
  hidden,
  onNavigate,
}: {
  hidden: boolean
  onNavigate: () => void
}) {
  const { pathname, chatHref } = useWorkspaceNavigation()
  const links = [
    {
      href: chatHref,
      label: '대화',
      active: pathname.startsWith('/chat'),
      path: 'M4 4h16v12H9l-5 4V4Z',
    },
    {
      href: '/wiki',
      label: '내 위키',
      active: pathname.startsWith('/wiki'),
      path: 'M4 4h6l2 2 2-2h6v16h-6l-2 1-2-1H4V4Zm8 2v15',
    },
    {
      href: '/graph',
      label: '전체 그래프',
      active: pathname === '/graph',
      path: 'M10 6h4M7 9v6m10-6v6M10 18h4M4 3h6v6H4V3Zm10 0h6v6h-6V3ZM4 15h6v6H4v-6Zm10 0h6v6h-6v-6Z',
    },
  ]
  return (
    <nav
      aria-label="주요 메뉴"
      className={`${hidden ? 'hidden' : 'flex'} border-gg-border bg-gg-surface shrink-0 border-t px-2 pb-[env(safe-area-inset-bottom)] md:hidden`}
    >
      {links.map((link) => (
        <Link
          key={link.label}
          href={link.href}
          prefetch={false}
          scroll={false}
          onClick={onNavigate}
          aria-current={link.active ? 'page' : undefined}
          className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium ${link.active ? 'text-gg-accent' : 'text-gg-muted hover:bg-gg-surface-raised'}`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth={link.active ? 1.9 : 1.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <path d={link.path} />
          </svg>
          {link.label}
        </Link>
      ))}
    </nav>
  )
}
