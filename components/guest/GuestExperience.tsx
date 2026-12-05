'use client'
import Link from 'next/link'
import Button from '@/components/ui/Button'
import ExampleGraph from './ExampleGraph'
import { example } from '@/lib/guest/example'
import { useGuestExperience } from '@/hooks/useGuestExperience'

export default function GuestExperience() {
  const {
    user,
    authError,
    exampleOpen,
    suggestionNotice,
    inputRef,
    handleOpenExample,
    handleCloseExample,
    handleSuggestion,
    isReady,
    isSaving,
    question,
    setQuestion,
    selected,
    readingWiki,
    panel,
    setPanel,
    error,
    conversationRef,
    wikiRef,
    returnRef,
    handleSelect,
    handleReturn,
    handleLogin,
  } = useGuestExperience()
  return (
    <div className="gg-system flex min-h-dvh flex-col bg-[var(--gg-ground)] text-[var(--gg-text)]">
      <a
        href="#question"
        className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white focus:p-4"
      >
        질문 입력으로 건너뛰기
      </a>
      <header>
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Link href="/" className="text-xl font-bold tracking-tight">
            GraphGrep<span className="text-[var(--gg-accent)]">.</span>
          </Link>
          <nav aria-label="체험 메뉴" className="flex items-center gap-1 sm:gap-3">
            <Button variant="quiet" disabled={!isReady || isSaving} onClick={handleOpenExample}>
              예시 대화 둘러보기
            </Button>
            {user ? (
              <span className="px-3 text-sm text-[var(--gg-muted)]">
                {user.name ?? '사용자'} · 로그인됨
              </span>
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
        <section hidden={!exampleOpen} aria-label="예시 탐색" className="py-6 sm:py-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-semibold">예시 대화 둘러보기</h1>
            <Button variant="secondary" onClick={handleCloseExample}>
              내 질문으로 돌아가기
            </Button>
          </div>
          <div className="mb-3 flex items-center gap-2 text-sm text-[var(--gg-muted)]">
            <span className="rounded border border-[var(--gg-border)] bg-white px-2 py-1 font-medium">
              공개 예시
            </span>
            <span>실제 사용자 대화가 아닌 체험용 콘텐츠예요.</span>
          </div>
          <div aria-label="체험 화면 전환" className="mb-3 flex gap-2 lg:hidden">
            {(['conversation', 'graph'] as const).map((item) => (
              <Button
                key={item}
                variant={panel === item ? 'primary' : 'secondary'}
                aria-pressed={panel === item}
                onClick={() => setPanel(item)}
              >
                {item === 'conversation' ? '대화 · 위키' : '그래프'}
              </Button>
            ))}
          </div>
          <div className="overflow-hidden rounded-2xl border border-[var(--gg-border)] bg-white lg:grid lg:grid-cols-[1.15fr_1fr]">
            <section
              aria-label="예시 대화와 위키"
              className={`${panel === 'conversation' ? 'flex' : 'hidden'} min-w-0 flex-col lg:flex lg:border-r lg:border-[var(--gg-border)]`}
            >
              <div className="border-b border-[var(--gg-border)] px-6 py-5">
                <h2 ref={returnRef} tabIndex={-1} className="font-semibold">
                  브라우저가 웹 페이지를 여는 과정
                </h2>
              </div>
              <div
                ref={conversationRef}
                hidden={readingWiki}
                className="h-[440px] overflow-y-auto p-6 sm:p-8"
              >
                <p className="mb-2 text-sm font-semibold text-[var(--gg-muted)]">예시 질문</p>
                <p className="mb-8 text-lg leading-8 font-medium">{example.question}</p>
                <p className="mb-3 text-sm font-semibold text-[var(--gg-accent)]">예시 답변</p>
                <p className="mb-6 leading-7">{example.introduction}</p>
                <ol className="space-y-6">
                  {example.concepts.map((c, index) => (
                    <li key={c.id}>
                      <h3 className="mb-2 font-semibold">
                        {index + 1}. {c.name} · {c.heading}
                      </h3>
                      <p className="leading-7 text-[var(--gg-muted)]">{c.content}</p>
                    </li>
                  ))}
                </ol>
              </div>
              {readingWiki && selected && (
                <div className="h-[440px] overflow-y-auto p-6 sm:p-8">
                  <Button variant="quiet" onClick={handleReturn}>
                    ← 대화로 돌아가기
                  </Button>
                  <article
                    ref={wikiRef}
                    tabIndex={-1}
                    aria-label={`${selected.name} 예시 위키 문단`}
                    className="gg-wiki mt-6 rounded-xl border border-[var(--gg-accent)] bg-[var(--gg-selection)] p-6"
                  >
                    <p className="mb-3 text-sm font-semibold text-[var(--gg-accent)]">
                      예시 위키 · {selected.name}
                    </p>
                    <h3 className="text-xl font-semibold">{selected.heading}</h3>
                    <p className="mt-4 leading-8">{selected.content}</p>
                    <pre className="mt-5 overflow-x-auto rounded-lg bg-white p-3 text-sm">
                      {selected.code}
                    </pre>
                  </article>
                  <p className="mt-5 text-sm text-[var(--gg-muted)]">
                    출처: 이 화면의 예시 대화 · 개인 위키에는 저장되지 않아요.
                  </p>
                </div>
              )}
            </section>
            <div className={`${panel === 'graph' ? 'block' : 'hidden'} lg:block`}>
              <ExampleGraph selectedId={selected?.id} onSelect={handleSelect} />
            </div>
          </div>
        </section>
        <div
          className={`mx-auto w-full max-w-3xl pb-[max(2rem,env(safe-area-inset-bottom))] ${exampleOpen ? 'sticky bottom-0 mt-auto bg-[var(--gg-ground)] pt-4' : 'pt-[clamp(3rem,8dvh,5rem)] sm:pt-[clamp(4rem,16dvh,10rem)]'}`}
        >
          <section hidden={exampleOpen} aria-label="새 질문" className="mb-8 text-center sm:mb-10">
            <h1 className="text-[28px] leading-snug font-semibold tracking-tight sm:text-4xl">
              어떤 개념이 궁금한가요?
            </h1>
            <p className="mt-3 text-sm leading-6 text-[var(--gg-muted)] sm:text-base">
              질문 하나에서 시작하는, 연결되는 지식.
            </p>
          </section>
          <form
            className="rounded-2xl border border-[var(--gg-border)] bg-white p-3 transition-colors focus-within:border-[var(--gg-accent)] sm:p-4"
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
              rows={1}
              maxLength={10000}
              placeholder="궁금한 내용을 입력하세요"
              aria-describedby="question-help"
              className="field-sizing-content max-h-48 min-h-16 w-full resize-none bg-transparent px-2 py-2 text-base leading-7 focus-visible:outline-none"
            />
            <div className="mt-2 flex items-center justify-between gap-4">
              <p className="pl-2 text-xs leading-5 text-[var(--gg-muted)]">
                {user
                  ? '채팅 연결 준비 중 · 질문은 전송되지 않아요'
                  : '로그인 후 질문을 보낼 수 있어요'}
              </p>
              <button
                type="submit"
                disabled={!isReady || isSaving || !question.trim() || Boolean(user)}
                aria-label={user ? '채팅 연결 준비 중' : '로그인하고 질문하기'}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[var(--gg-accent)] text-white transition-colors hover:bg-[var(--gg-accent-hover)] disabled:cursor-not-allowed disabled:bg-[var(--gg-ground)] disabled:text-[var(--gg-muted)] disabled:opacity-100"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  className="size-5"
                >
                  <path d="M12 19V5m-6 6 6-6 6 6" />
                </svg>
              </button>
            </div>
          </form>
          <div
            hidden={exampleOpen}
            aria-label="추천 질문"
            className="mt-6 flex flex-col items-stretch gap-2 sm:flex-row sm:justify-center"
          >
            {[
              { label: 'HTTP와 HTTPS', question: 'HTTP와 HTTPS는 어떻게 다른가요?' },
              { label: 'React 상태 관리', question: 'React의 상태는 어떻게 관리하나요?' },
              { label: '데이터베이스 인덱스', question: '데이터베이스 인덱스는 왜 빠른가요?' },
            ].map((suggestion) => (
              <button
                key={suggestion.question}
                type="button"
                aria-label={suggestion.question}
                disabled={!isReady || isSaving}
                onClick={() => handleSuggestion(suggestion.question)}
                className="flex min-h-11 items-center justify-between gap-3 rounded-full border border-[var(--gg-border)] px-4 py-2 text-sm text-[var(--gg-muted)] transition-colors hover:border-[var(--gg-accent)] hover:bg-white hover:text-[var(--gg-text)] disabled:opacity-45"
              >
                {suggestion.label}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="size-3.5 shrink-0"
                >
                  <path d="M7 17 17 7M7 7h10v10" />
                </svg>
              </button>
            ))}
          </div>
          <p role="status" className="mt-3 text-center text-sm leading-6 text-[var(--gg-muted)]">
            {suggestionNotice}
          </p>
          <p
            id="question-help"
            className="mt-4 text-center text-xs leading-5 text-[var(--gg-muted)]"
          >
            로그인 전에 질문을 임시 보관해요. 서버 초안은 24시간 동안 복원할 수 있어요.
          </p>
        </div>
        {user && (
          <p role="status" className="mx-auto mb-6 max-w-3xl text-sm text-[var(--gg-muted)]">
            로그인됐어요. 채팅 기능은 준비 중이며 복원한 질문은 자동 전송되지 않았어요.
          </p>
        )}
        {(error || authError) && (
          <p
            role="alert"
            className="mx-auto my-4 max-w-2xl rounded-lg bg-[#faedec] p-4 text-sm leading-6 text-[#a33c36]"
          >
            {error || authError}
          </p>
        )}
      </main>
    </div>
  )
}
