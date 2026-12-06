'use client'
import Link from 'next/link'
import { useId } from 'react'
import { useComposeFocus } from '@/hooks/useComposeFocus'
import { useChatWorkspace } from './ChatWorkspace'
import { chatBusy } from '@/hooks/chat/controller'
import Button from '@/components/ui/Button'
import { ErrorToast } from '@/components/ui/Toast'
import Spinner from '@/components/ui/Spinner'
import MessageList from './MessageList'
import ChatIcon from './ChatIcon'

const SUGGESTIONS = [
  'React의 상태와 props는 어떻게 다른가요?',
  'HTTP와 HTTPS의 차이를 설명해 주세요.',
]
export default function ChatInterface() {
  const chat = useChatWorkspace()
  const inputId = useId()
  const helpId = useId()
  const { state } = chat
  const busy = chatBusy(state)
  const unavailable =
    state.phase === 'loading' ||
    state.phase === 'error' ||
    state.phase === 'unconfirmed' ||
    state.authExpired ||
    chat.handoffLoading
  const inputRef = useComposeFocus(!busy && !unavailable)
  const overLimit = [...state.question].length > 10000
  const status = getStatus(state.phase)
  return (
    <main id="conversation" className="flex min-h-0 flex-1 flex-col" tabIndex={-1}>
      {state.phase === 'loading' && (
        <div className="flex flex-1 items-center justify-center">
          <Spinner label="저장된 대화를 불러오고 있어요…" />
        </div>
      )}
      {state.phase !== 'loading' &&
        state.phase !== 'error' &&
        state.messages.length === 0 &&
        !state.partial && (
          <section className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col justify-center overflow-y-auto px-6 py-10 md:px-10">
            <h2 className="text-3xl leading-tight font-semibold tracking-tight md:text-[2.5rem]">
              어떤 개념이 궁금한가요?
            </h2>
            <p className="mt-5 max-w-lg text-base leading-8 text-[var(--gg-muted)]">
              이해되지 않는 개념부터 시작해 보세요.
              <br />
              질문과 답변은 이 대화에 저장돼요.
            </p>
            <div className="mt-9 flex flex-col items-start gap-2">
              {SUGGESTIONS.map((question) => (
                <button
                  key={question}
                  disabled={busy || unavailable}
                  onClick={() => {
                    if (!state.question.trim()) chat.handleQuestion(question)
                  }}
                  className="min-h-11 rounded-lg py-2 text-left text-sm text-[var(--gg-muted)] underline decoration-[var(--gg-border)] underline-offset-4 hover:text-[var(--gg-accent)] disabled:opacity-50"
                >
                  {question}
                </button>
              ))}
            </div>
          </section>
        )}
      {state.phase === 'error' && !state.messages.length && (
        <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6">
          <h2 className="text-2xl font-semibold">대화를 불러오지 못했어요</h2>
          <p className="mt-4 text-[var(--gg-muted)]">
            연결과 로그인 상태를 확인하거나 새 대화를 시작해 주세요.
          </p>
          <Button variant="secondary" className="mt-6 self-start" onClick={chat.handleNew}>
            새 대화 시작
          </Button>
        </section>
      )}
      {(state.messages.length > 0 || state.partial) && (
        <MessageList
          key={chat.scope}
          scope={chat.scope}
          messages={state.messages}
          partial={state.partial}
          hasMore={Boolean(state.cursor)}
          loadingMore={state.loadingMore}
          onOlder={chat.handleOlder}
        />
      )}
      <div className="w-full shrink-0 px-5 pb-5 md:pb-7">
        <div className="mx-auto max-w-3xl">
          <div
            role="status"
            aria-live="polite"
            className="mb-3 text-sm leading-6 text-[var(--gg-muted)]"
          >
            {status}
          </div>
          {state.phase === 'failed' && (
            <div className="mb-3 rounded-xl bg-[#faedec] p-4 text-sm leading-6 text-[#a33c36]">
              답변을 완성하지 못했어요. 질문은 저장되어 있어요.
              <Button variant="quiet" className="ml-1" onClick={() => void chat.handleRetry()}>
                답변 다시 시도
              </Button>
            </div>
          )}
          {state.phase === 'cancelled' && (
            <div className="mb-3 text-sm leading-6 text-[var(--gg-muted)]">
              답변 생성을 중단했어요. 부분 답변은 저장하지 않았어요.
              <Button variant="quiet" onClick={() => void chat.handleRetry()}>
                답변 다시 시도
              </Button>
            </div>
          )}
          {state.phase === 'unconfirmed' && (
            <div className="mb-3 rounded-xl bg-[#fbf0db] p-4 text-sm leading-6 text-[#805b19]">
              질문 접수 여부를 확인하지 못했어요. 중복 전송을 막기 위해 같은 요청으로 확인해 주세요.
              <Button variant="secondary" onClick={() => void chat.handleRetry()}>
                접수 상태 확인
              </Button>
            </div>
          )}
          <ErrorToast error={state.error} />
          <ErrorToast
            error={chat.handoffError ? `초안을 가져오지 못했어요. ${chat.handoffError}` : null}
          />
          <ErrorToast
            error={
              state.storageWarning
                ? '브라우저에 복구 정보를 보관할 수 없어요. 새로고침 전에 질문을 복사해 주세요.'
                : null
            }
          />
          {state.phase === 'error' && !state.authExpired && (
            <div className="mb-3 flex gap-2">
              <Button variant="quiet" onClick={() => void chat.handleReload()}>
                대화 다시 불러오기
              </Button>
            </div>
          )}
          {state.authExpired && (
            <Link
              href={`/login?intent=restore&returnTo=${encodeURIComponent(chat.sessionId ? `/chat/${chat.sessionId}` : '/chat')}`}
              className="mb-3 block text-sm font-semibold text-[var(--gg-accent)] underline"
            >
              다시 로그인
            </Link>
          )}
          {chat.handoffError && (
            <div className="mb-3">
              <Button variant="quiet" onClick={chat.handleHandoffRetry}>
                초안 다시 불러오기
              </Button>
            </div>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (!busy && !unavailable && !overLimit) void chat.handleSend()
            }}
            className="rounded-xl border border-[var(--gg-border)] bg-white p-3 focus-within:border-[var(--gg-accent)]"
          >
            <label htmlFor={inputId} className="sr-only">
              질문
            </label>
            <textarea
              ref={inputRef}
              id={inputId}
              value={state.question}
              onChange={(event) => chat.handleQuestion(event.target.value)}
              disabled={busy || unavailable}
              rows={2}
              aria-describedby={overLimit ? helpId : undefined}
              aria-invalid={overLimit || undefined}
              placeholder="궁금한 개념을 질문해 보세요"
              className="max-h-40 min-h-16 w-full resize-y bg-transparent px-2 py-2 text-base leading-7 outline-none disabled:opacity-55"
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing &&
                  event.keyCode !== 229
                ) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
            />
            <div className="flex items-center justify-end gap-3 px-1">
              {overLimit && (
                <p id={helpId} className="mr-auto text-xs leading-5 text-[#a33c36]">
                  질문은 10,000자까지 입력할 수 있어요.
                </p>
              )}
              {busy ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!state.generationId || state.cancelling}
                  onClick={() => void chat.handleCancel()}
                >
                  <ChatIcon name="stop" className="size-4" />
                  {state.cancelling ? '중단 중…' : '중단'}
                </Button>
              ) : (
                <Button type="submit" disabled={unavailable || !state.question.trim() || overLimit}>
                  <ChatIcon name="send" className="size-4" />
                  전송
                </Button>
              )}
            </div>
          </form>
          <p className="mt-3 text-center text-xs leading-5 text-[var(--gg-muted)]">
            AI 답변은 정확하지 않을 수 있어요. 중요한 내용은 한 번 더 확인해 주세요.
          </p>
        </div>
      </div>
    </main>
  )
}
function getStatus(phase: string) {
  if (phase === 'sending') return '질문을 접수하고 있어요…'
  if (phase === 'streaming') return '답변을 작성하고 있어요. 다른 대화로 이동해도 계속 생성돼요.'
  if (phase === 'recovering') return '저장된 답변 상태를 확인하고 있어요…'
  return ''
}
