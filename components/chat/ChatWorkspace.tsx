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
import { ErrorToast } from '@/components/ui/Toast'
import ChatIcon from './ChatIcon'
import WorkspaceHeader from '@/components/navigation/WorkspaceHeader'
import WikiWorkspace from '@/components/wiki/WikiWorkspace'
import SessionGraph from '@/components/graph/SessionGraph'
import { useSessionGraphPresence } from '@/hooks/useSessionGraphPresence'
import { useGraphWorkspace } from '@/hooks/useGraphWorkspace'
import { useWikiJobMonitor } from '@/hooks/useWikiJobMonitor'
import { useWikiNavigation } from '@/hooks/useWikiNavigation'

const ChatContext = createContext<ChatWorkspaceModel | null>(null)
export function useChatWorkspace() {
  const context = useContext(ChatContext)
  if (!context) throw new Error('Chat workspace is missing')
  return context
}
type ChatWorkspaceProps = { userId: string; name: string; children: ReactNode }
export default function ChatWorkspace({ userId, name, children }: ChatWorkspaceProps) {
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
  const graphUI = useGraphWorkspace()
  const { hasGraph, discoveryError, retrying, handleRetry } = useSessionGraphPresence(
    chat.sessionId
  )
  const wikiUI = useWikiNavigation()
  useWikiJobMonitor(userId)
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
        className="gg-system flex h-dvh min-h-0 flex-col bg-white text-[var(--gg-text)]"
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
              className={`relative flex shrink-0 flex-col border-r border-[var(--gg-border)] bg-[var(--gg-ground)] ${mobileOpen ? 'fixed! inset-y-0 left-0 z-30 w-72 max-w-[85vw]' : 'hidden'} ${isExpanded ? 'md:flex md:w-[var(--sidebar-width)]' : 'md:flex md:w-14'}`}
            >
              <div className="flex min-h-16 shrink-0 items-center justify-between px-3 md:hidden">
                <span className="text-xl font-bold tracking-tight">GraphGrep.</span>
                <button
                  type="button"
                  className="flex size-11 items-center justify-center rounded-lg text-[var(--gg-muted)] hover:bg-white"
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
              <div className="flex min-h-18 shrink-0 items-center gap-3 border-b border-[var(--gg-border)] px-4 md:px-8">
                <h1 className="min-w-0 flex-1 truncate text-base font-semibold">{pageTitle}</h1>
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
              <>
                <ErrorToast
                  error={
                    !hasGraph && discoveryError
                      ? '개념을 정리하지 못했어요. 대화는 계속할 수 있어요.'
                      : null
                  }
                />
                {!hasGraph && discoveryError && (
                  <div className="px-5 py-2">
                    <Button variant="quiet" disabled={retrying} onClick={handleRetry}>
                      {retrying ? '다시 확인 중…' : '개념 정리 다시 시도'}
                    </Button>
                  </div>
                )}
                {hasGraph && (
                  <div
                    role="group"
                    aria-label="학습 화면 선택"
                    className="flex shrink-0 gap-2 border-b border-[var(--gg-border)] px-4 py-2 xl:hidden"
                  >
                    <Button
                      variant={graphUI.mobilePanel === 'chat' ? 'primary' : 'quiet'}
                      aria-pressed={graphUI.mobilePanel === 'chat'}
                      onClick={() => graphUI.handlePanel('chat')}
                    >
                      대화
                    </Button>
                    <Button
                      variant={graphUI.mobilePanel === 'graph' ? 'primary' : 'quiet'}
                      aria-pressed={graphUI.mobilePanel === 'graph'}
                      onClick={() => graphUI.handlePanel('graph')}
                    >
                      그래프
                    </Button>
                  </div>
                )}
                <div className="flex min-h-0 flex-1">
                  <div
                    className={`${!hasGraph || graphUI.mobilePanel === 'chat' ? 'flex' : 'hidden'} relative min-w-0 flex-1 flex-col xl:flex`}
                  >
                    {children}
                  </div>
                  <div
                    className={
                      hasGraph
                        ? `${graphUI.mobilePanel === 'graph' ? 'flex' : 'hidden'} min-h-0 w-full flex-col border-l border-[var(--gg-border)] xl:flex xl:w-[44%] xl:min-w-80`
                        : 'hidden'
                    }
                  >
                    {chat.sessionId && (
                      <SessionGraph
                        key={chat.sessionId}
                        sessionId={chat.sessionId}
                        enabled={!isWorkspacePage && (graphUI.graphVisible || !hasGraph)}
                        onOpenWiki={(selection) => {
                          wikiUI.handleOpen(selection)
                          graphUI.handlePanel('chat')
                        }}
                        refreshKey={graphRefreshKey}
                        initialView={graphUI.views.get(chat.sessionId)}
                        onViewChange={(view) => {
                          if (chat.sessionId) graphUI.views.set(chat.sessionId, view)
                        }}
                      />
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </ChatContext.Provider>
  )
}
