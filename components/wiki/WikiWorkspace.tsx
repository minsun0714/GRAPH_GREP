'use client'
import type { ReactNode } from 'react'
import { WikiLibraryContext, useWikiLibrary } from '@/hooks/useWikiLibrary'
import { wikiApiAdapter } from '@/hooks/wiki/apiAdapter'
import WikiList from './WikiList'
import SidebarResizeHandle from '@/components/ui/SidebarResizeHandle'
import type { useSidebarResize } from '@/hooks/useSidebarResize'
type WikiWorkspaceProps = {
  userId: string
  children: ReactNode
  expanded: boolean
  resize: ReturnType<typeof useSidebarResize>
}
export default function WikiWorkspace({ userId, children, expanded, resize }: WikiWorkspaceProps) {
  const { listRef, readerRef, ...library } = useWikiLibrary(userId)
  const showList = library.listOpen || !library.selectedId
  return (
    <WikiLibraryContext.Provider
      value={{
        storageScope: library.storageScope,
        selectedId: library.selectedId,
        onShowList: library.handleShowList,
      }}
    >
      <main id="wiki-page" tabIndex={-1} className="flex min-h-0 flex-1">
        {!expanded && (
          <div
            aria-hidden="true"
            className="hidden w-14 shrink-0 border-r border-[var(--gg-border)] bg-[var(--gg-ground)] md:block"
          />
        )}
        <aside
          id="wiki-sidebar"
          ref={listRef}
          aria-label="위키 탐색 목록"
          className={`${showList ? 'flex' : 'hidden'} relative min-h-0 w-full shrink-0 flex-col border-r border-[var(--gg-border)] bg-[var(--gg-ground)] ${expanded ? 'md:flex md:w-[var(--sidebar-width)]' : 'md:hidden'}`}
        >
          <WikiList
            adapter={wikiApiAdapter}
            visible
            onOpen={library.handleOpen}
            onClose={library.handleHideList}
            onDismiss={library.selectedId ? library.handleHideList : undefined}
            standalone
            compact
          />
          {expanded && <SidebarResizeHandle label="위키 목록 너비 조절" resize={resize} />}
        </aside>
        <div
          ref={readerRef}
          className={`${showList ? 'hidden' : 'flex'} min-w-0 flex-1 flex-col md:flex`}
        >
          {children}
        </div>
      </main>
    </WikiLibraryContext.Provider>
  )
}
