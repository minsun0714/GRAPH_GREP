'use client'
import { createContext, useContext, type CSSProperties, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { useChat, type ChatWorkspaceModel } from '@/hooks/useChat'
import { useSessions } from '@/hooks/useSessions'
import { useLogout } from '@/hooks/useLogout'
import SidebarResizeHandle from '@/components/ui/SidebarResizeHandle'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import { useWikiSidebar } from '@/hooks/useWikiSidebar'
import { useWorkspaceUI } from '@/hooks/useWorkspaceUI'
import SessionSidebar from '@/components/sessions/SessionSidebar'
import Button from '@/components/ui/Button'
import ChatIcon from './ChatIcon'
import WorkspaceHeader from '@/components/navigation/WorkspaceHeader'
import WikiWorkspace from '@/components/wiki/WikiWorkspace'
import SessionGraphDialog from '@/components/graph/SessionGraphDialog'
import { useWikiCompletionNotifications } from '@/hooks/useWikiCompletionNotifications'
import { useWikiJobMonitor } from '@/hooks/useWikiJobMonitor'

const ChatContext = createContext<ChatWorkspaceModel | null>(null)
export function useChatWorkspace() {
  const context = useContext(ChatContext)
  if (!context) throw new Error('Chat workspace is missing')
  return context
}
type ChatWorkspaceProps = { userId: string; name: string; image?: string; children: ReactNode }
export default function ChatWorkspace({ userId, name, image, children }: ChatWorkspaceProps) {
  const pathname = usePathname()
  const isGlobalGraph = pathname === '/graph'
  const isWiki = pathname === '/wiki' || pathname.startsWith('/wiki/')
  const isWorkspacePage = isGlobalGraph || isWiki
  let pageTitle = '새 대화'
  let skipTarget = '#conversation'
  let skipLabel = '대화로 바로 가기'
  if (isGlobalGraph) {
    pageTitle = '전체 지식 그래프'
    skipTarget = '#global-graph'
    skipLabel = '전체 그래프로 바로 가기'
  }
  if (isWiki) {
    pageTitle = '내 위키'
    skipTarget = '#wiki-page'
    skipLabel = '위키로 바로 가기'
  }
  const chat = useChat(userId)
  const sessions = useSessions()
  useWikiJobMonitor(userId)
  useWikiCompletionNotifications(userId)
  const graphRefreshKey = chat.state.messages
    .filter((message) => message.role === 'assistant')
    .map((message) => message.id)
    .join('|')
  const { isSigningOut, logoutError, handleLogout } = useLogout({
    userId,
    onSignedOut: () => chat.controller.dispose(),
  })
  const {
    isExpanded,
    mobileOpen,
    sidebarRef,
    toggleRef,
    handleToggle,
    handleClose,
    handleNavigate,
  } = useWorkspaceUI()
  const resize = useSidebarResize(userId)
  const wikiSidebar = useWikiSidebar()
  let sidebarControl:
    | {
        label: string
        controls: string
        expanded: boolean
        onToggle: () => void
        desktopOnly?: boolean
      }
    | undefined
  if (isWiki) {
    sidebarControl = {
      label: '위키 목록',
      controls: 'wiki-sidebar',
      expanded: wikiSidebar.expanded,
      onToggle: wikiSidebar.handleToggle,
      desktopOnly: true,
    }
  } else if (!isGlobalGraph) {
    sidebarControl = {
      label: '대화 목록',
      controls: 'session-sidebar',
      expanded: isExpanded,
      onToggle: handleToggle,
    }
  }
  const selected = sessions.sessions.find((session) => session.id === chat.sessionId)
  if (!isWorkspacePage) pageTitle = selected?.title ?? chat.state.session?.title ?? '새 대화'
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
      <div
        style={{ '--sidebar-width': `${resize.width}px` } as CSSProperties}
        className="gg-system text-gg-text flex h-dvh min-h-0 flex-col bg-white"
      >
        <a
          href={skipTarget}
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-4"
        >
          {skipLabel}
        </a>
        <div inert={mobileOpen || undefined}>
          <WorkspaceHeader
            name={name}
            image={image}
            isSigningOut={isSigningOut}
            logoutError={logoutError}
            onLogout={handleLogout}
            onNavigate={handleNavigate}
            sidebarToggleRef={isWiki ? undefined : toggleRef}
            sidebar={sidebarControl}
          />
        </div>
        <div className="flex min-h-0 flex-1">
          {!isWorkspacePage && mobileOpen && (
            <button
              tabIndex={-1}
              aria-label="대화 목록 닫기"
              onClick={handleClose}
              className="fixed inset-0 z-20 bg-black/30 md:hidden"
            />
          )}
          {!isWorkspacePage && (
            <aside
              id="session-sidebar"
              ref={sidebarRef}
              aria-label="대화 목록"
              style={{ '--sidebar-width': `${resize.width}px` } as CSSProperties}
              className={`border-gg-border bg-gg-ground relative flex shrink-0 flex-col border-r ${mobileOpen ? 'fixed! inset-y-0 left-0 z-30 w-72 max-w-[85vw]' : 'hidden'} ${isExpanded ? 'md:flex md:w-[var(--sidebar-width)]' : 'md:flex md:w-14'}`}
            >
              <div className="flex min-h-16 shrink-0 items-center justify-between px-3 md:hidden">
                <span className="text-xl font-bold tracking-tight">GraphGrep.</span>
                <button
                  type="button"
                  className="text-gg-muted flex size-11 items-center justify-center rounded-lg hover:bg-white"
                  aria-label="대화 목록 접기"
                  onClick={handleClose}
                >
                  <ChatIcon name="close" />
                </button>
              </div>
              {isExpanded && (
                <div className="shrink-0 px-3 pt-3">
                  <Button
                    variant="secondary"
                    className="w-full justify-center"
                    aria-label="새 대화 시작"
                    title="새 대화 시작"
                    onClick={handleNew}
                  >
                    <ChatIcon name="plus" />
                  </Button>
                </div>
              )}
              {isExpanded && (
                <div id="session-list-content" className="flex min-h-0 flex-1 flex-col">
                  <SessionSidebar
                    {...sessions}
                    currentId={chat.sessionId}
                    onSelect={handleClose}
                    onDeleted={handleDeleted}
                  />
                </div>
              )}
              {isExpanded && <SidebarResizeHandle label="대화 목록 너비 조절" resize={resize} />}
            </aside>
          )}
          <div className="flex min-w-0 flex-1 flex-col" inert={mobileOpen || undefined}>
            {!isWorkspacePage && (
              <div className="border-gg-border flex min-h-18 shrink-0 items-center gap-3 border-b px-4 md:px-8">
                <h1 className="min-w-0 flex-1 truncate text-base font-semibold">{pageTitle}</h1>
                {chat.sessionId && (
                  <SessionGraphDialog
                    title={pageTitle}
                    key={chat.sessionId}
                    sessionId={chat.sessionId}
                    refreshKey={graphRefreshKey}
                    canExtract={Boolean(graphRefreshKey)}
                  />
                )}
              </div>
            )}
            {isWorkspacePage ? (
              <>
                {isWiki && <h1 className="sr-only">내 위키</h1>}
                {isWiki ? (
                  <WikiWorkspace userId={userId} expanded={wikiSidebar.expanded} resize={resize}>
                    {children}
                  </WikiWorkspace>
                ) : (
                  children
                )}
              </>
            ) : (
              <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
            )}
          </div>
        </div>
      </div>
    </ChatContext.Provider>
  )
}
