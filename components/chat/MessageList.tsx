'use client'
import type { Message } from '@/types/api'
import { useMessageScroll } from '@/hooks/useMessageScroll'
import Button from '@/components/ui/Button'
import ChatIcon from './ChatIcon'
import MessageBubble from './MessageBubble'

type MessageListProps = {
  scope?: string
  messages: Message[]
  partial: string
  hasMore: boolean
  loadingMore: boolean
  onOlder: () => Promise<void>
}
export default function MessageList({
  scope,
  messages,
  partial,
  hasMore,
  loadingMore,
  onOlder,
}: MessageListProps) {
  const { scrollRef, showLatest, handleScroll, handleLatest } = useMessageScroll(
    messages,
    partial,
    scope
  )
  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        tabIndex={0}
        aria-label="대화 내용"
        className="h-full overflow-y-auto px-5 py-6 md:px-10"
      >
        <div className="mx-auto max-w-3xl">
          {hasMore && (
            <div className="mb-4 text-center">
              <Button variant="quiet" disabled={loadingMore} onClick={() => void onOlder()}>
                {loadingMore ? '불러오는 중…' : '이전 메시지 보기'}
              </Button>
            </div>
          )}
          {messages.map((message) => (
            <MessageBubble key={message.id} role={message.role} content={message.content} />
          ))}
          {partial && <MessageBubble role="assistant" content={partial} temporary />}
        </div>
      </div>
      {showLatest && (
        <button
          type="button"
          aria-label="최근 답변으로 이동"
          title="최근 답변으로 이동"
          onClick={handleLatest}
          className="absolute right-6 bottom-4 flex size-10 items-center justify-center rounded-full border border-[var(--gg-border)] bg-white text-[var(--gg-muted)] shadow-sm hover:bg-[var(--gg-ground)]"
        >
          <ChatIcon name="arrow-down" className="size-5" />
        </button>
      )}
    </div>
  )
}
