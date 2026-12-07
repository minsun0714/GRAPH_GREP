'use client'
import { useId } from 'react'
import { useSessionMenu } from '@/hooks/useSessionMenu'

type SessionMenuProps = {
  title: string
  onAction: (action: 'rename' | 'delete') => void
}
export default function SessionMenu({ title, onAction }: SessionMenuProps) {
  const id = useId()
  const { triggerRef, menuRef, ...menu } = useSessionMenu(onAction)
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`${title} 메뉴`}
        title="대화 메뉴"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-controls={id}
        popoverTarget={id}
        onClick={menu.handlePosition}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            menu.handleOpen()
          }
        }}
        className="text-gg-muted hover:bg-gg-surface-raised flex size-11 shrink-0 items-center justify-center rounded-lg"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="12" cy="5" r="1.7" />
          <circle cx="12" cy="12" r="1.7" />
          <circle cx="12" cy="19" r="1.7" />
        </svg>
      </button>
      <div
        id={id}
        ref={menuRef}
        popover="auto"
        role="menu"
        aria-label={`${title} 메뉴`}
        onToggle={(event) => menu.setOpen(event.newState === 'open')}
        onKeyDown={menu.handleKeyDown}
        style={menu.position}
        className="gg-system border-gg-border bg-gg-surface text-gg-text fixed m-0 w-40 rounded-xl border p-1 text-sm shadow-md"
      >
        <button
          role="menuitem"
          onClick={() => menu.handleAction('rename')}
          className="hover:bg-gg-surface-raised focus:bg-gg-surface-raised min-h-11 w-full rounded-lg px-3 text-left"
        >
          제목 변경
        </button>
        <button
          role="menuitem"
          onClick={() => menu.handleAction('delete')}
          className="text-gg-error hover:bg-gg-surface-raised focus:bg-gg-surface-raised min-h-11 w-full rounded-lg px-3 text-left"
        >
          삭제
        </button>
      </div>
    </>
  )
}
