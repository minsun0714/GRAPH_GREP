'use client'
import { useId } from 'react'
import { useSourceDialog } from '@/hooks/useSourceDialog'
import ChatIcon from '@/components/chat/ChatIcon'
import Link from 'next/link'
import type { Source } from '@/types/api'
import { useWikiSource } from '@/hooks/useWikiSource'
import { useWikiAnchor } from '@/hooks/useWikiAnchor'
import Button from '@/components/ui/Button'
import Spinner from '@/components/ui/Spinner'
import MessageBubble from '@/components/chat/MessageBubble'
import { ChatApiError } from '@/hooks/chat/apiAdapter'
type WikiSourceProps = {
  source: Source
  onBack: () => void
}
export default function WikiSource({ source, onBack }: WikiSourceProps) {
  const dialogRef = useSourceDialog()
  const titleId = useId()
  const model = useWikiSource(source)
  const ref = useWikiAnchor(
    source.messageId,
    model.found ? (source.messageId ?? 'ready') : undefined,
    model.found
  )
  const authExpired = model.error instanceof ChatApiError && model.error.status === 401
  const deleted = model.error instanceof ChatApiError && model.error.status === 404
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onBack()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onBack()
      }}
      className="gg-system border-gg-border text-gg-text fixed inset-0 m-auto h-[calc(100dvh-1rem)] max-h-none w-[calc(100%-1rem)] max-w-3xl overflow-hidden rounded-2xl border bg-white p-0 shadow-xl backdrop:bg-black/40 md:h-[min(85dvh,900px)]"
    >
      <section aria-label="원본 대화 확인" className="flex h-full min-h-0 flex-col">
        <div className="border-gg-border flex shrink-0 flex-wrap items-start justify-between gap-2 border-b px-6 py-3 md:px-8">
          <h2 id={titleId} className="min-w-0 flex-1 text-xl leading-9 font-semibold break-words">
            {source.sessionTitle}
          </h2>
          {deleted && <span className="text-gg-muted self-center text-sm">삭제된 대화</span>}
          <button
            type="button"
            aria-label="원본 대화 닫기"
            title="원본 대화 닫기"
            onClick={onBack}
            className="text-gg-muted hover:bg-gg-ground flex size-11 shrink-0 items-center justify-center rounded-lg"
          >
            <ChatIcon name="close" />
          </button>
        </div>
        <div
          ref={ref}
          tabIndex={-1}
          className="relative min-h-0 flex-1 overflow-y-auto px-6 py-6 md:px-8"
        >
          {model.isFetching && (
            <div className="flex justify-center py-6">
              <Spinner label="원본 대화를 찾고 있어요…" />
            </div>
          )}
          {model.error && (
            <p role="alert" className="text-gg-muted mb-4 text-sm">
              {deleted
                ? '출처 없음 · 원본 대화가 삭제되었어요. 위키 내용은 그대로 남아 있어요.'
                : '원본 대화를 불러오지 못했어요.'}
            </p>
          )}
          {model.error && (
            <div className="flex flex-wrap gap-2">
              {authExpired && (
                <Link
                  className="text-gg-accent text-sm underline"
                  href={`/login?intent=restore&returnTo=${encodeURIComponent(`/chat/${source.sessionId}`)}`}
                >
                  다시 로그인
                </Link>
              )}
              {!deleted && !authExpired && (
                <Button variant="secondary" onClick={() => void model.refetch()}>
                  다시 불러오기
                </Button>
              )}
            </div>
          )}
          {!model.found && !model.hasNextPage && !model.isPending && !model.error && (
            <p className="text-gg-muted mb-4 text-sm">
              해당 메시지를 찾을 수 없어 남아 있는 대화를 보여드려요.
            </p>
          )}
          {model.hasNextPage && model.found && (
            <Button
              variant="quiet"
              disabled={model.isFetching}
              onClick={() => void model.fetchNextPage()}
            >
              이전 메시지 보기
            </Button>
          )}
          {!model.error &&
            model.messages.map((message) => (
              <div
                key={message.id}
                data-section-key={message.id}
                tabIndex={-1}
                className={
                  message.id === source.messageId ? 'rounded-xl bg-gg-selection p-4' : ''
                }
              >
                <MessageBubble role={message.role} content={message.content} />
              </div>
            ))}
        </div>
        {model.isSuccess && !model.error && (
          <footer className="shrink-0 border-t border-gg-border bg-white p-4 md:px-6">
            <Link
              href={`/chat/${encodeURIComponent(source.sessionId)}?compose=1`}
              prefetch={false}
              scroll={false}
              aria-label={`’${source.sessionTitle}’에서 이어 묻기`}
              title={`’${source.sessionTitle}’에서 이어 묻기`}
              className="flex min-h-12 w-full min-w-0 items-center justify-center gap-1 rounded-xl bg-gg-accent px-4 py-3 text-sm font-semibold text-white hover:bg-gg-accent-hover"
            >
              <span className="truncate">’{source.sessionTitle}’</span>
              <span className="shrink-0">에서 이어 묻기</span>
            </Link>
          </footer>
        )}
      </section>
    </dialog>
  )
}
