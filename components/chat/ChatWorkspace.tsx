'use client'
import { createContext, useContext, type ReactNode } from 'react'
import Link from 'next/link'
import { useChat, type ChatWorkspaceModel } from '@/hooks/useChat'
import { useSessions } from '@/hooks/useSessions'
import { useLogout } from '@/hooks/useLogout'
import { useWorkspaceUI } from '@/hooks/useWorkspaceUI'
import SessionSidebar from '@/components/sessions/SessionSidebar'
import Button from '@/components/ui/Button'
import ChatIcon from './ChatIcon'

const ChatContext = createContext<ChatWorkspaceModel | null>(null)
export function useChatWorkspace() {
  const context = useContext(ChatContext)
  if (!context) throw new Error('Chat workspace is missing')
  return context
}
type ChatWorkspaceProps = { userId: string; name: string; children: ReactNode }
export default function ChatWorkspace({ userId, name, children }: ChatWorkspaceProps) {
  const chat = useChat(userId)
  const sessions = useSessions()
  const { isSigningOut, logoutError, handleLogout } = useLogout({
    userId,
    onSignedOut: () => chat.controller.dispose(),
  })
  const { expanded, isExpanded, mobileOpen, sidebarRef, toggleRef, handleToggle, handleClose } =
    useWorkspaceUI()
  const selected = sessions.sessions.find((session) => session.id === chat.sessionId)
  function handleDeleted(id: string) {
    chat.controller.forget(id)
    if (chat.sessionId === id) chat.handleNew()
  }
  function handleNew() {
    chat.handleNew()
    handleClose()
  }
  return (
    <ChatContext.Provider value={chat}>
      <div className="gg-system flex h-dvh min-h-0 bg-white text-[var(--gg-text)]">
        <a
          href="#conversation"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-4"
        >
          대화로 바로 가기
        </a>
        {mobileOpen && (
          <button
            tabIndex={-1}
            aria-label="대화 목록 닫기"
            onClick={handleClose}
            className="fixed inset-0 z-20 bg-black/30 md:hidden"
          />
        )}
        <aside
          id="session-sidebar"
          ref={sidebarRef}
          aria-label="대화 목록"
          className={`${mobileOpen ? 'fixed inset-y-0 left-0 z-30 flex' : 'hidden'} ${expanded ? 'md:relative md:flex' : 'md:hidden'} w-72 max-w-[85vw] shrink-0 flex-col border-r border-[var(--gg-border)] bg-[var(--gg-ground)]`}
        >
          <div className="flex items-center justify-between px-5 py-5">
            <Link href="/chat" className="text-xl font-bold tracking-tight">
              GraphGrep.
            </Link>
            <Button
              variant="quiet"
              className="px-2 md:hidden"
              aria-label="목록 닫기"
              onClick={handleClose}
            >
              <ChatIcon name="close" />
            </Button>
          </div>
          <SessionSidebar
            {...sessions}
            currentId={chat.sessionId}
            onNew={handleNew}
            onSelect={handleClose}
            onDeleted={handleDeleted}
          />
          <div className="border-t border-[var(--gg-border)] px-5 py-5 text-sm text-[var(--gg-muted)]">
            <span className="block truncate font-medium text-[var(--gg-text)]">{name}</span>
            <span className="mt-1 block">나의 학습 공간</span>
            <Button
              variant="quiet"
              className="mt-3 -ml-3"
              disabled={isSigningOut}
              onClick={() => void handleLogout()}
            >
              <ChatIcon name="logout" className="size-4" />
              {isSigningOut ? '로그아웃 중…' : '로그아웃'}
            </Button>
            {logoutError && (
              <p role="alert" className="mt-2 text-sm leading-6 text-[#a33c36]">
                {logoutError}
              </p>
            )}
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col" inert={mobileOpen || undefined}>
          <header className="flex min-h-18 shrink-0 items-center gap-3 border-b border-[var(--gg-border)] px-4 md:px-8">
            <button
              ref={toggleRef}
              className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[var(--gg-muted)] hover:bg-[var(--gg-ground)]"
              aria-label="대화 목록 펼치기 또는 접기"
              aria-controls="session-sidebar"
              aria-expanded={isExpanded}
              onClick={handleToggle}
            >
              <ChatIcon name="sidebar" />
            </button>
            <h1 className="min-w-0 flex-1 truncate text-base font-semibold">
              {selected?.title ?? chat.state.session?.title ?? '새 대화'}
            </h1>
            <Button variant="quiet" className="shrink-0" onClick={handleNew}>
              <ChatIcon name="plus" />새 대화
            </Button>
          </header>
          {children}
        </div>
      </div>
    </ChatContext.Provider>
  )
}
