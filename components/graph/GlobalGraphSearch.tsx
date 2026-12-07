'use client'
import { useGraphSearch } from '@/hooks/useGraphSearch'
import ChatIcon from '@/components/chat/ChatIcon'
type GlobalGraphSearchProps = {
  query: string
  validQuery: boolean
  onQuery: (value: string) => void
}
export default function GlobalGraphSearch({ query, validQuery, onQuery }: GlobalGraphSearchProps) {
  const { open, inputRef, buttonRef, handleToggle, handleClose } = useGraphSearch()
  return (
    <div className="absolute top-4 left-4 z-20 max-w-[calc(100%-2rem)]">
      <button
        ref={buttonRef}
        type="button"
        aria-label={query ? '개념 검색 열기 · 필터 적용 중' : '개념 검색 열기'}
        aria-expanded={open}
        aria-controls="global-graph-search"
        onClick={handleToggle}
        className="bg-gg-canvas relative flex size-11 items-center justify-center rounded-full border border-white/10 text-white/80 hover:bg-white/10"
      >
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m16 16 5 5" />
        </svg>
        {query && <span className="bg-gg-surface absolute top-2 right-2 size-1.5 rounded-full" />}
      </button>
      {open && (
        <section
          id="global-graph-search"
          aria-label="그래프 검색"
          className="bg-gg-canvas mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-white/10 p-3 text-white"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              handleClose()
            }
          }}
        >
          <div className="flex items-center gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">개념 검색</span>
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(event) => onQuery(event.target.value)}
                placeholder="이름 또는 별칭 검색"
                aria-invalid={!validQuery}
                aria-describedby="graph-search-help"
                className="min-h-11 w-full rounded-lg border border-white/30 bg-transparent px-3 text-base text-white placeholder:text-white/60"
              />
            </label>
            <button
              type="button"
              aria-label="검색 닫기"
              onClick={handleClose}
              className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/15"
            >
              <ChatIcon name="close" />
            </button>
          </div>
          <p id="graph-search-help" className={validQuery ? 'sr-only' : 'mt-2 text-sm text-white'}>
            {validQuery
              ? '검색한 개념과 그 사이의 관계만 표시해요. 최대 100자.'
              : '검색어를 100자 이내로 줄여 주세요.'}
          </p>
          {query && (
            <button
              type="button"
              className="mt-2 min-h-11 px-2 text-sm text-white underline"
              onClick={() => onQuery('')}
            >
              검색 지우기
            </button>
          )}
        </section>
      )}
    </div>
  )
}
