'use client'
import Link from 'next/link'
import { useRef, useState, type KeyboardEvent } from 'react'
import ChatIcon from '@/components/chat/ChatIcon'
import { useGuestExperience } from '@/hooks/useGuestExperience'
import LandingExample, { type ExampleTab } from './landing/LandingExample'
import examples from './landing/examples.json'
import './landing/landing.css'

const tabs = [
  ['chat', '대화'],
  ['wiki', '위키'],
  ['graph', '그래프'],
] as const
export default function GuestExperience() {
  const {
    user,
    authError,
    inputRef,
    isReady,
    isSaving,
    question,
    setQuestion,
    error,
    handleLogin,
  } = useGuestExperience()
  const [selected, setSelected] = useState(examples[0].id)
  const [tab, setTab] = useState<ExampleTab>('chat')
  const rail = useRef<HTMLDivElement>(null)
  const [bounds, setBounds] = useState({ start: true, end: false })
  const example = examples.find((item) => item.id === selected) ?? examples[0]
  function move(direction: number) {
    const element = rail.current
    if (!element) return
    const child = element.firstElementChild as HTMLElement
    element.scrollBy({
      left: direction * (child.offsetWidth + 16),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  function navigateKeywords(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const buttons = Array.from(rail.current?.querySelectorAll('button') ?? [])
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? buttons.length - 1
          : Math.max(0, Math.min(buttons.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)))
    buttons[next]?.focus({ preventScroll: true })
    buttons[next]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  return (
    <div className="gg-system landing-dark">
      <a href="#question" className="sr-only focus:not-sr-only">
        질문 입력으로 건너뛰기
      </a>
      <div className="landing-shell">
        <header className="landing-header">
          <Link href="/" className="landing-brand">
            GraphGrep<span>.</span>
          </Link>
          <span className="landing-audience">개발자를 위한 키워드 학습</span>
          <button
            disabled={!isReady || isSaving}
            onClick={() => void handleLogin('restore')}
            className="landing-login"
          >
            {user ? '대화로 이동' : '로그인'}
          </button>
        </header>
        <main>
          <section className="landing-intro">
            <h1>나중에 알아보려던 키워드.</h1>
            <p>하나 골라 AI와 어떻게 공부하는지 살펴보세요.</p>
            <div className="landing-carousel-head">
              <div>
                <button
                  aria-label="이전 키워드 보기"
                  disabled={bounds.start}
                  onClick={() => move(-1)}
                >
                  <ChatIcon name="arrow-down" className="size-4 rotate-90" />
                </button>
                <button aria-label="다음 키워드 보기" disabled={bounds.end} onClick={() => move(1)}>
                  <ChatIcon name="arrow-down" className="size-4 -rotate-90" />
                </button>
              </div>
            </div>
          </section>
          <section aria-label="학습 키워드 예시" aria-roledescription="캐러셀">
            <div
              className="landing-rail"
              ref={rail}
              onKeyDown={navigateKeywords}
              onScroll={(event) => {
                const el = event.currentTarget
                setBounds({
                  start: el.scrollLeft < 2,
                  end: el.scrollLeft >= el.scrollWidth - el.clientWidth - 2,
                })
              }}
            >
              {examples.map((item) => (
                <button
                  key={item.id}
                  className="landing-keyword"
                  aria-pressed={selected === item.id}
                  onClick={() => setSelected(item.id)}
                >
                  <strong>
                    {item.name}
                    {selected === item.id && <span aria-hidden="true">✓</span>}
                  </strong>
                </button>
              ))}
            </div>
          </section>
          <section className="landing-example" aria-label="학습 예시">
            <div className="landing-tabs" role="tablist" aria-label="학습 예시 화면">
              {tabs.map(([value, label], index) => (
                <button
                  key={value}
                  id={`example-tab-${value}`}
                  role="tab"
                  aria-selected={tab === value}
                  aria-controls="example-panel"
                  tabIndex={tab === value ? 0 : -1}
                  onClick={() => setTab(value)}
                  onKeyDown={(event) => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
                    event.preventDefault()
                    const next =
                      event.key === 'Home'
                        ? 0
                        : event.key === 'End'
                          ? 2
                          : (index + (event.key === 'ArrowRight' ? 1 : 2)) % 3
                    setTab(tabs[next][0])
                    document.getElementById(`example-tab-${tabs[next][0]}`)?.focus()
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <div
              id="example-panel"
              role="tabpanel"
              aria-labelledby={`example-tab-${tab}`}
              tabIndex={0}
              className="landing-panel"
            >
              <LandingExample key={selected} example={example} tab={tab} />
            </div>
          </section>
          <form
            className="landing-start"
            onSubmit={(event) => {
              event.preventDefault()
              void handleLogin('send')
            }}
          >
            <label htmlFor="question">알아보려다 미뤄둔 키워드가 있나요?</label>
            <div className="landing-composer">
              <textarea
                id="question"
                aria-label="질문 입력"
                ref={inputRef}
                disabled={!isReady || isSaving}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                rows={2}
                maxLength={10000}
                placeholder="미뤄둔 키워드를 입력하세요"
              />
              <button
                type="submit"
                aria-label="전송"
                disabled={!isReady || isSaving || !question.trim()}
              >
                <ChatIcon name="send" />
              </button>
            </div>
              {(error || authError) && (
              <p role="alert" className="landing-error">
                {error || authError}
              </p>
            )}
          </form>
        </main>
        <footer className="landing-footer">
          <span>GraphGrep</span>
          <span>키워드에서 시작하는 개발자의 학습</span>
        </footer>
      </div>
    </div>
  )
}
