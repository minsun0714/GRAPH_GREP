'use client'
import Link from 'next/link'
import { useWikiList } from '@/hooks/useWikiList'
import { WikiApiError, wikiError } from '@/hooks/wiki/apiAdapter'
import type { WikiAdapter, WikiSelection } from '@/hooks/wiki/contracts'
import Button from '@/components/ui/Button'
type WikiListProps = {
  adapter: WikiAdapter
  visible: boolean
  onOpen: (selection: WikiSelection) => void
  returnLabel?: string
  standalone?: boolean
  onClose: () => void
}
export default function WikiList({
  adapter,
  visible,
  onOpen,
  onClose,
  returnLabel = '대화로 돌아가기',
  standalone = false,
}: WikiListProps) {
  const {
    query,
    input,
    setInput,
    q,
    items,
    target,
    deleting,
    error,
    notice,
    dialogRef,
    headingRef,
    handleDelete,
    handleCancel,
    handleConfirm,
    handleSearch,
  } = useWikiList(adapter, visible)
  const tooLong = [...input.trim()].length > 100
  return (
    <section aria-label="내 위키 목록" className="flex h-full min-h-0 flex-col">
      {!standalone && (
        <div className="border-b border-[var(--gg-border)] p-3">
          <Button variant="quiet" onClick={onClose}>
            {returnLabel}
          </Button>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-8 md:px-8">
        <div className="mx-auto max-w-3xl">
          <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold">
            내 위키
          </h2>
          <p className="mt-3 text-sm leading-7 text-[var(--gg-muted)]">
            대화에서 배운 개념을 다시 찾아보세요.
          </p>
          <form
            className="mt-6 flex gap-2"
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
                aria-describedby="wiki-search-help"
                placeholder="위키 검색"
                className="min-h-11 w-full rounded-lg border border-[var(--gg-border)] px-3 text-base"
              />
            </label>
            <Button type="submit" variant="secondary" disabled={tooLong}>
              검색
            </Button>
          </form>
          <p id="wiki-search-help" className="mt-2 text-xs text-[var(--gg-muted)]">
            {tooLong
              ? '검색어는 100자까지 입력할 수 있어요.'
              : '검색어를 입력하고 검색을 눌러 주세요.'}
          </p>
          <p role="status" className="mt-4 text-sm text-[var(--gg-accent)]">
            {notice}
          </p>
          {query.isPending && (
            <p role="status" className="mt-8">
              위키를 불러오고 있어요…
            </p>
          )}
          {query.error && (
            <div role="alert" className="mt-6 text-sm text-[#a33c36]">
              <p>{wikiError(query.error)}</p>
              <Button variant="quiet" onClick={() => void query.refetch()}>
                목록 다시 불러오기
              </Button>
              {query.error instanceof WikiApiError && query.error.status === 401 && (
                <Link
                  href={`/login?intent=restore&returnTo=${encodeURIComponent(`/wiki${q ? `?q=${encodeURIComponent(q)}` : ''}`)}`}
                  className="underline"
                >
                  다시 로그인
                </Link>
              )}
            </div>
          )}
          {!query.isPending && !query.error && items.length === 0 && (
            <div className="py-16">
              <h3 className="text-xl font-medium">
                {q ? '검색 결과가 없어요' : '아직 만든 위키가 없어요'}
              </h3>
              <p className="mt-4 text-sm leading-7 text-[var(--gg-muted)]">
                {q
                  ? '다른 검색어로 찾아보세요.'
                  : '그래프에서 개념을 선택해 대화 내용을 위키로 정리해 보세요.'}
              </p>
              {!q && (
                <Link
                  href="/graph"
                  className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[var(--gg-accent)] px-4 font-medium text-white"
                >
                  그래프에서 개념 찾기
                </Link>
              )}
            </div>
          )}
          <ul className="mt-4 divide-y divide-[var(--gg-border)]">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-4">
                <button
                  className="min-w-0 flex-1 rounded-lg py-2 text-left hover:text-[var(--gg-accent)]"
                  onClick={() => onOpen({ conceptId: item.conceptId })}
                >
                  <span className="block text-lg font-medium break-words">{item.title}</span>
                  <span className="mt-2 block text-xs text-[var(--gg-muted)]">
                    {new Date(item.updatedAt).toLocaleDateString('ko-KR')} 정리
                  </span>
                </button>
                <Button
                  variant="quiet"
                  aria-label={`${item.title} 위키 삭제`}
                  onClick={() => handleDelete(item)}
                >
                  삭제
                </Button>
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
      <dialog
        ref={dialogRef}
        aria-labelledby="wiki-delete-title"
        aria-describedby="wiki-delete-description"
        onCancel={(event) => {
          event.preventDefault()
          handleCancel()
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-6 text-[var(--gg-text)] shadow-xl backdrop:bg-black/30"
      >
        <h2 id="wiki-delete-title" className="text-xl font-semibold">
          위키를 삭제할까요?
        </h2>
        <p id="wiki-delete-description" className="mt-4 text-sm leading-7 break-words">
          ‘{target?.title}’의 위키 본문과 출처 연결을 삭제해요. 개념, 그래프 관계, 원본 대화는 남아
          있어요. 삭제한 위키는 되돌릴 수 없어요.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-[#a33c36]">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" autoFocus disabled={deleting} onClick={handleCancel}>
            취소
          </Button>
          <Button disabled={deleting} onClick={() => void handleConfirm()}>
            {deleting ? '삭제 중…' : '위키 삭제'}
          </Button>
        </div>
      </dialog>
    </section>
  )
}
