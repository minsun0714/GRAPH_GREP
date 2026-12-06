'use client'
import { createContext, useContext, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useChat, type ChatWorkspaceModel } from '@/hooks/useChat'
import { useSessions } from '@/hooks/useSessions'
import { useLogout } from '@/hooks/useLogout'
import { useWorkspaceUI } from '@/hooks/useWorkspaceUI'
import SessionSidebar from '@/components/sessions/SessionSidebar'
import Button from '@/components/ui/Button'
import ChatIcon from './ChatIcon'
import SessionGraph from '@/components/graph/SessionGraph'
import { useGraphWorkspace } from '@/hooks/useGraphWorkspace'
import { useWikiNavigation } from '@/hooks/useWikiNavigation'
import { wikiApiAdapter } from '@/hooks/wiki/apiAdapter'
import WikiReader from '@/components/wiki/WikiReader'
import WikiList from '@/components/wiki/WikiList'

const ChatContext = createContext<ChatWorkspaceModel | null>(null)
export function useChatWorkspace() {
  const context = useContext(ChatContext)
  if (!context) throw new Error('Chat workspace is missing')
  return context
}
type ChatWorkspaceProps = { userId: string; name: string; children: ReactNode }
export default function ChatWorkspace({ userId, name, children }: ChatWorkspaceProps) {
  const isGlobalGraph = usePathname() === '/graph'
  const chat = useChat(userId)
  const sessions = useSessions()
  const graphUI = useGraphWorkspace()
  const wikiUI = useWikiNavigation(chat.scope)
  const graphRefreshKey = chat.state.messages
    .filter((message) => message.role === 'assistant')
    .map((message) => message.id)
    .join('|')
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
    wikiUI.handleClose()
    chat.handleNew()
    handleClose()
  }
  return (
    <ChatContext.Provider value={chat}>
      <div className="gg-system flex h-dvh min-h-0 bg-white text-[var(--gg-text)]">
        <a
          href={isGlobalGraph ? '#global-graph' : '#conversation'}
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-4"
        >
          {isGlobalGraph ? '전체 그래프로 바로 가기' : '대화로 바로 가기'}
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
          <Link
            href="/graph"
            prefetch={false}
            onClick={handleClose}
            aria-current={isGlobalGraph ? 'page' : undefined}
            className={`mx-4 mb-1 rounded-lg px-3 py-3 text-sm font-medium ${isGlobalGraph ? 'bg-[var(--gg-selection)] text-[var(--gg-accent)]' : 'hover:bg-white'}`}
          >
            전체 그래프
          </Link>
          <Button
            variant="quiet"
            className="mx-4 mb-3 justify-start"
            onClick={() => {
              wikiUI.handleList()
              graphUI.handlePanel('chat')
              handleClose()
            }}
          >
            내 위키
          </Button>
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
              {isGlobalGraph
                ? '전체 지식 그래프'
                : (selected?.title ?? chat.state.session?.title ?? '새 대화')}
            </h1>
            <Button variant="quiet" className="shrink-0" onClick={handleNew}>
              <ChatIcon name="plus" />새 대화
            </Button>
          </header>
          {isGlobalGraph ? (
            children
          ) : (
            <>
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
                  {wikiUI.visible === 'chat' ? '대화' : '위키'}
                </Button>
                <Button
                  variant={graphUI.mobilePanel === 'graph' ? 'primary' : 'quiet'}
                  aria-pressed={graphUI.mobilePanel === 'graph'}
                  onClick={() => graphUI.handlePanel('graph')}
                >
                  그래프
                </Button>
              </div>
              <div className="flex min-h-0 flex-1">
                <div
                  className={`${graphUI.mobilePanel === 'chat' ? 'flex' : 'hidden'} relative min-w-0 flex-1 flex-col xl:flex`}
                >
                  <div
                    className={
                      wikiUI.visible === 'chat'
                        ? 'flex min-h-0 flex-1 flex-col'
                        : 'invisible absolute inset-0 flex flex-col'
                    }
                    inert={wikiUI.visible !== 'chat'}
                  >
                    {children}
                  </div>
                  <div
                    className={
                      wikiUI.visible === 'list' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'
                    }
                  >
                    <WikiList
                      adapter={wikiApiAdapter}
                      visible={wikiUI.visible === 'list'}
                      onOpen={wikiUI.handleOpen}
                      onClose={wikiUI.handleClose}
                    />
                  </div>
                  {wikiUI.readers.map((selection) => {
                    const key = `${selection.conceptId}:${selection.sessionId ?? ''}`
                    const visible = wikiUI.visible === 'reader' && wikiUI.selectedKey === key
                    return (
                      <div
                        key={key}
                        className={visible ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}
                      >
                        <WikiReader
                          selection={selection}
                          adapter={wikiApiAdapter}
                          visible={visible}
                          visit={wikiUI.visit}
                          onClose={wikiUI.handleClose}
                          onList={wikiUI.handleList}
                        />
                      </div>
                    )
                  })}
                </div>
                <div
                  className={`${graphUI.mobilePanel === 'graph' ? 'flex' : 'hidden'} min-h-0 w-full flex-col border-l border-[var(--gg-border)] xl:flex xl:w-[44%] xl:min-w-80`}
                >
                  {chat.sessionId ? (
                    <SessionGraph
                      key={chat.sessionId}
                      sessionId={chat.sessionId}
                      enabled={graphUI.graphVisible}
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
                  ) : (
                    <section
                      aria-label="세션 그래프"
                      className="flex h-full flex-col bg-[var(--gg-ground)] p-6"
                    >
                      <h2 className="font-semibold">이 대화의 개념</h2>
                      <div className="flex flex-1 flex-col items-center justify-center text-center">
                        <h3 className="text-lg font-medium">질문에서 연결이 시작돼요</h3>
                        <p className="mt-3 max-w-xs text-sm leading-7 text-[var(--gg-muted)]">
                          답변이 완성되면 개념과 관계를 이곳에서 살펴볼 수 있어요.
                        </p>
                      </div>
                    </section>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </ChatContext.Provider>
  )
}
