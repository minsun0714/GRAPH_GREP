'use client'
import type { ReactNode } from 'react'
import { WikiLibraryContext, useWikiLibrary } from '@/hooks/useWikiLibrary'
import { wikiApiAdapter } from '@/hooks/wiki/apiAdapter'
import WikiList from './WikiList'
import SidebarResizeHandle from '@/components/ui/SidebarResizeHandle'
import type { useSidebarResize } from '@/hooks/useSidebarResize'
type WikiWorkspaceProps = {
  listOpen: boolean
  onListOpen: (open: boolean) => void
  userId: string
  children: ReactNode
  expanded: boolean
  resize: ReturnType<typeof useSidebarResize>
}
export default function WikiWorkspace({
  userId,
  children,
  expanded,
  resize,
  listOpen,
  onListOpen,
}: WikiWorkspaceProps) {
  const { listRef, readerRef, ...library } = useWikiLibrary(userId, listOpen, onListOpen)
  const showList = library.listOpen || !library.selectedId
  return (
    <WikiLibraryContext.Provider
      value={{
        storageScope: library.storageScope,
        selectedId: library.selectedId,
        forgetConcept: library.forgetConcept,
        onShowList: library.handleShowList,
      }}
    >
      <main id="wiki-page" tabIndex={-1} className="flex min-h-0 flex-1">
        {!expanded && (
          <div
            aria-hidden="true"
            className="border-gg-border bg-gg-ground hidden w-14 shrink-0 border-r md:block"
          />
        )}
        <aside
          onKeyDown={(event) => {
            if (
              event.key === 'Escape' &&
              library.listOpen &&
              library.selectedId &&
              !event.defaultPrevented
            ) {
              event.stopPropagation()
              library.handleHideList()
            }
          }}
          id="wiki-sidebar"
          ref={listRef}
          aria-label="위키 탐색 목록"
          className={`${showList ? 'flex' : 'hidden'} border-gg-border bg-gg-ground relative min-h-0 w-full shrink-0 flex-col border-r ${expanded ? 'md:flex md:w-[var(--sidebar-width)]' : 'md:hidden'}`}
        >
          <WikiList
            adapter={wikiApiAdapter}
            visible
            onOpen={library.handleOpen}
            onClose={library.handleHideList}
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
