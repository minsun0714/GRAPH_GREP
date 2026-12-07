'use client'
import { createContext, useContext, useState, type CSSProperties, type ReactNode } from 'react'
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
import MobileNavigation from '@/components/navigation/MobileNavigation'
import { useMobileKeyboard } from '@/hooks/useMobileKeyboard'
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
    mobileToggleRef,
    handleToggle,
    handleClose,
    handleNavigate,
  } = useWorkspaceUI()
  const resize = useSidebarResize(userId)
  const wikiSidebar = useWikiSidebar()
  const [wikiListOpen, setWikiListOpen] = useState(false)
  const keyboard = useMobileKeyboard()
  function navigate() {
    handleNavigate()
    setWikiListOpen(false)
  }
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
      desktopOnly: true,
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
        style={
          {
            '--sidebar-width': `${resize.width}px`,
            '--workspace-height': keyboard.height ? `${keyboard.height}px` : undefined,
          } as CSSProperties
        }
        className="gg-system text-gg-text bg-gg-ground flex h-[var(--workspace-height,100dvh)] min-h-0 flex-col md:h-dvh"
      >
        <a
          href={skipTarget}
          className="focus:bg-gg-surface sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-4"
        >
          {skipLabel}
        </a>
        <div>
          <WorkspaceHeader
            name={name}
            image={image}
            isSigningOut={isSigningOut}
            logoutError={logoutError}
            onLogout={handleLogout}
            onNavigate={navigate}
            sidebarToggleRef={isWiki ? undefined : toggleRef}
            sidebar={sidebarControl}
            mobileToggleRef={mobileToggleRef}
            mobileSidebar={
              isGlobalGraph
                ? undefined
                : isWiki
                  ? {
                      label: '위키 목록',
                      controls: 'wiki-sidebar',
                      expanded: wikiListOpen || pathname === '/wiki',
                      onToggle: () => setWikiListOpen((open) => !open),
                    }
                  : {
                      label: '대화 목록',
                      controls: 'session-sidebar',
                      expanded: mobileOpen,
                      onToggle: handleToggle,
                    }
            }
          />
        </div>
        <div className="flex min-h-0 flex-1">
          {!isWorkspacePage && (
            <aside
              id="session-sidebar"
              ref={sidebarRef}
              aria-label="대화 목록"
              style={{ '--sidebar-width': `${resize.width}px` } as CSSProperties}
              className={`border-gg-border bg-gg-ground relative shrink-0 flex-col md:border-r ${mobileOpen ? 'flex w-full' : 'hidden'} ${isExpanded ? 'md:flex md:w-[var(--sidebar-width)]' : 'md:flex md:w-14'}`}
            >
              <h2 tabIndex={-1} className="px-4 pt-5 text-xl font-semibold outline-none md:hidden">
                대화 목록
              </h2>
              <div className={`${isExpanded ? 'block' : 'hidden'} shrink-0 px-3 pt-3`}>
                <Button
                  variant="secondary"
                  className="w-full justify-center"
                  aria-label="새 대화 시작"
                  title="새 대화 시작"
                  onClick={handleNew}
                >
                  <ChatIcon name="plus" />
                  <span className="md:sr-only">새 대화</span>
                </Button>
              </div>
              <div
                id="session-list-content"
                className={`${isExpanded ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col`}
              >
                <SessionSidebar
                  {...sessions}
                  currentId={chat.sessionId}
                  onSelect={handleClose}
                  onDeleted={handleDeleted}
                />
              </div>
              {isExpanded && <SidebarResizeHandle label="대화 목록 너비 조절" resize={resize} />}
            </aside>
          )}
          <div
            className={`${mobileOpen && !isWorkspacePage ? 'hidden md:flex' : 'flex'} min-w-0 flex-1 flex-col`}
          >
            {!isWorkspacePage && (
              <div className="border-gg-border shrink-0 border-b px-4 py-3 md:flex md:min-h-18 md:items-center md:gap-3 md:px-8 md:pb-0">
                <div className="flex items-center justify-between gap-3 md:contents">
                  <h1 className="min-w-0 flex-1 text-base leading-7 font-semibold break-words">
                    {pageTitle}
                  </h1>
                  <div className="shrink-0 md:hidden">
                    <SessionSidebar
                      {...sessions}
                      sessions={
                        selected ? [selected] : chat.state.session ? [chat.state.session] : []
                      }
                      actionsOnly
                      currentId={chat.sessionId}
                      onSelect={handleClose}
                      onDeleted={handleDeleted}
                    />
                  </div>
                </div>
                {chat.sessionId && (
                  <div>
                    <SessionGraphDialog
                      title={pageTitle}
                      key={chat.sessionId}
                      sessionId={chat.sessionId}
                      refreshKey={graphRefreshKey}
                      canExtract={Boolean(graphRefreshKey)}
                    />
                  </div>
                )}
              </div>
            )}
            {isWorkspacePage ? (
              <>
                {isWiki && <h1 className="sr-only">내 위키</h1>}
                {isWiki ? (
                  <WikiWorkspace
                    userId={userId}
                    expanded={wikiSidebar.expanded}
                    resize={resize}
                    listOpen={wikiListOpen}
                    onListOpen={setWikiListOpen}
                  >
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
        <MobileNavigation hidden={keyboard.open} onNavigate={navigate} />
      </div>
    </ChatContext.Provider>
  )
}
