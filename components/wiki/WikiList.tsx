'use client'
import { useUnreadWikis } from '@/hooks/useWikiCompletionNotifications'
import TopicSelect from '@/components/tags/TopicSelect'
import Link from 'next/link'
import { useWikiList } from '@/hooks/useWikiList'
import { WikiApiError, wikiError } from '@/hooks/wiki/apiAdapter'
import type { WikiAdapter, WikiSelection } from '@/hooks/wiki/contracts'
import ChatIcon from '@/components/chat/ChatIcon'
import Button from '@/components/ui/Button'
import { ErrorToast } from '@/components/ui/Toast'
type WikiListProps = {
  onDismiss?: () => void
  adapter: WikiAdapter
  visible: boolean
  onOpen: (selection: WikiSelection) => void
  returnLabel?: string
  compact?: boolean
  standalone?: boolean
  onClose: () => void
}
export default function WikiList({
  onDismiss,
  adapter,
  visible,
  onOpen,
  onClose,
  returnLabel = '대화로 돌아가기',
  standalone = false,
  compact = false,
}: WikiListProps) {
  const unread = useUnreadWikis()
  const { query, scrollRef, selectedId, input, setInput, q, tag, items, headingRef, handleSearch } =
    useWikiList(adapter, visible)
  const tooLong = [...input.trim()].length > 100
  return (
    <section aria-label="내 위키 목록" className="flex h-full min-h-0 flex-col">
      {!standalone && (
        <div className="border-gg-border border-b p-3">
          <Button variant="quiet" onClick={onClose}>
            {returnLabel}
          </Button>
        </div>
      )}
      <div
        className={
          compact
            ? 'flex min-h-0 flex-1 flex-col px-4 py-5'
            : 'flex min-h-0 flex-1 flex-col px-6 py-5 md:px-8'
        }
      >
        <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
          <h2 ref={headingRef} tabIndex={-1} className="sr-only">
            내 위키
          </h2>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              handleSearch()
            }}
          >
            <label className="min-w-0 flex-1">
              <span className="sr-only">위키 검색</span>
              <input
                type="search"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                aria-invalid={tooLong}
                aria-describedby={tooLong ? 'wiki-search-help' : undefined}
                placeholder="위키 검색"
                className="border-gg-border min-h-11 w-full rounded-lg border px-3 text-base"
              />
            </label>
            <Button type="submit" variant="secondary" disabled={tooLong}>
              검색
            </Button>
            {onDismiss && (
              <Button
                type="button"
                variant="quiet"
                className="shrink-0 px-2 md:hidden"
                aria-label="위키 목록 닫기"
                title="위키 목록 닫기"
                onClick={onDismiss}
              >
                <ChatIcon name="close" />
              </Button>
            )}
          </form>
          <TopicSelect className="mt-3" />
          {tooLong && (
            <p id="wiki-search-help" className="text-gg-error mt-2 text-xs">
              검색어는 100자까지 입력할 수 있어요.
            </p>
          )}
          <div
            key={`${q}:${tag}`}
            ref={scrollRef}
            aria-label="위키 목록 스크롤"
            className="min-h-0 flex-1 overflow-y-auto"
          >
            {query.isPending && (
              <ul
                aria-label="위키를 불러오고 있어요…"
                aria-busy="true"
                className="divide-gg-border mt-4 divide-y"
              >
                {Array.from({ length: 5 }).map((_, i) => (
                  <li key={i} className="px-2 py-4">
                    <div
                      className="bg-gg-border h-5 rounded-full motion-safe:animate-pulse"
                      style={{ width: `${[65, 80, 50, 72, 58][i]}%` }}
                    />
                    <div className="bg-gg-border mt-2 h-3 w-24 rounded-full motion-safe:animate-pulse" />
                  </li>
                ))}
              </ul>
            )}
            <ErrorToast error={query.error ? wikiError(query.error) : null} />
            {query.error && (
              <div className="mt-6 flex flex-wrap gap-2">
                <Button variant="quiet" onClick={() => void query.refetch()}>
                  목록 다시 불러오기
                </Button>
                {query.error instanceof WikiApiError && query.error.status === 401 && (
                  <Link
                    href={`/login?intent=restore&returnTo=${encodeURIComponent(`/wiki${q ? `?q=${encodeURIComponent(q)}` : ''}`)}`}
                    className="text-sm underline"
                  >
                    다시 로그인
                  </Link>
                )}
              </div>
            )}
            {!query.isPending && !query.error && items.length === 0 && (
              <div className="py-16">
                <h3 className="text-xl font-medium">
                  {q || tag ? '검색 결과가 없어요' : '아직 만든 위키가 없어요'}
                </h3>
                <p className="text-gg-muted mt-4 text-sm leading-7">
                  {q || tag
                    ? '다른 검색어나 주제로 찾아보세요.'
                    : '그래프에서 개념을 선택해 대화 내용을 위키로 정리해 보세요.'}
                </p>
                {!q && !tag && (
                  <Link
                    href="/graph"
                    className="bg-gg-accent mt-6 inline-flex min-h-11 items-center rounded-lg px-4 font-medium text-white"
                  >
                    그래프에서 개념 찾기
                  </Link>
                )}
              </div>
            )}
            <ul className="divide-gg-border mt-4 divide-y">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={`flex items-center gap-1 rounded-lg px-2 py-2 ${selectedId === item.conceptId ? 'bg-gg-selection' : ''}`}
                >
                  <button
                    className="hover:text-gg-accent min-w-0 flex-1 rounded-lg py-2 text-left"
                    aria-current={selectedId === item.conceptId ? 'page' : undefined}
                    title={item.title}
                    onClick={() => onOpen({ conceptId: item.conceptId })}
                  >
                    <span
                      className={
                        compact
                          ? 'line-clamp-2 text-sm font-medium break-words'
                          : 'block text-lg font-medium break-words'
                      }
                    >
                      {item.title}
                    </span>
                  </button>
                  {unread.data.includes(item.conceptId) && (
                    <span role="img" aria-label="새로 정리됨" className="text-gg-accent shrink-0">
                      <ChatIcon name="sparkle" className="size-3.5" />
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {query.hasNextPage && (
              <Button
                className="mt-6 w-full"
                variant="secondary"
                disabled={query.isFetching}
                onClick={() => void query.fetchNextPage()}
              >
                {query.isFetching ? '불러오는 중…' : '위키 더 보기'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
