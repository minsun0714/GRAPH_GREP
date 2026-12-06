'use client'
import Link from 'next/link'
import Button from '@/components/ui/Button'
import ChatIcon from '@/components/chat/ChatIcon'
import { useGuestExperience } from '@/hooks/useGuestExperience'

export default function GuestExperience() {
  const {
    user,
    authError,
    inputRef,
    handleSuggestion,
    isReady,
    isSaving,
    question,
    setQuestion,
    error,
    handleLogin,
  } = useGuestExperience()
  return (
    <div className="gg-system bg-gg-ground text-gg-text flex min-h-dvh flex-col">
      <a
        href="#question"
        className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white focus:p-4"
      >
        질문 입력으로 건너뛰기
      </a>
      <header>
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Link href="/" className="text-xl font-bold tracking-tight">
            GraphGrep<span className="text-gg-accent">.</span>
          </Link>
          <nav aria-label="체험 메뉴" className="flex items-center gap-1 sm:gap-3">
            {user ? (
              <span className="text-gg-muted px-3 text-sm">{user.name ?? '사용자'} · 로그인됨</span>
            ) : (
              <Button
                variant="secondary"
                disabled={!isReady || isSaving}
                onClick={() => handleLogin('restore')}
              >
                로그인
              </Button>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-5 sm:px-8">
        <div className="mx-auto w-full max-w-3xl pt-16 pb-[max(2rem,env(safe-area-inset-bottom))] sm:pt-24">
          <section aria-label="새 질문" className="mb-8 text-center sm:mb-10">
            <h1 className="text-3xl leading-snug font-semibold tracking-tight sm:text-4xl">
              어떤 개념이 궁금한가요?
            </h1>
            <p className="text-gg-muted mt-3 text-sm leading-6 sm:text-base">
              AI 답변이 개념 그래프로 쌓여요.
            </p>
          </section>
          <form
            className="border-gg-border focus-within:border-gg-accent rounded-xl border bg-white p-3"
            onSubmit={(event) => {
              event.preventDefault()
              handleLogin('send')
            }}
          >
            <label htmlFor="question" className="sr-only">
              질문 입력
            </label>
            <textarea
              id="question"
              ref={inputRef}
              disabled={!isReady || isSaving}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              rows={2}
              maxLength={10000}
              placeholder="궁금한 개념을 질문해 보세요"
              className="max-h-40 min-h-16 w-full resize-y bg-transparent px-2 py-2 text-base leading-7 outline-none focus-visible:outline-none"
            />
            <div className="flex items-center justify-end gap-3 px-1">
              <Button type="submit" disabled={!isReady || isSaving || !question.trim()}>
                <ChatIcon name="send" className="size-4" />
                전송
              </Button>
            </div>
          </form>
          <div aria-label="추천 질문" className="mt-5 flex flex-wrap justify-center gap-2">
            {[
              { label: 'HTTP와 HTTPS', question: 'HTTP와 HTTPS는 어떻게 다른가요?' },
              { label: 'React 상태 관리', question: 'React의 상태는 어떻게 관리하나요?' },
              { label: '데이터베이스 인덱스', question: '데이터베이스 인덱스는 왜 빠른가요?' },
            ].map((suggestion) => (
              <button
                key={suggestion.question}
                type="button"
                aria-label={suggestion.question}
                disabled={!isReady || isSaving || Boolean(question.trim())}
                onClick={() => handleSuggestion(suggestion.question)}
                className="border-gg-border text-gg-muted hover:border-gg-accent hover:text-gg-text rounded-full border px-4 py-2 text-sm transition-colors hover:bg-white disabled:opacity-45"
              >
                {suggestion.label}
              </button>
            ))}
          </div>
        </div>
        {(error || authError) && (
          <p
            role="alert"
            className="bg-gg-error-bg text-gg-error mx-auto my-4 max-w-2xl rounded-lg p-4 text-sm leading-6"
          >
            {error || authError}
          </p>
        )}
      </main>
    </div>
  )
}
