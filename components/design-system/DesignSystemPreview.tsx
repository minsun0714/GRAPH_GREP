'use client'

import { useRef, useState } from 'react'
import Button from './PreviewButton'

const concepts = {
  DNS: {
    title: '주소를 IP로 바꾸는 DNS',
    description:
      '브라우저는 도메인 이름에 해당하는 IP 주소를 찾습니다. 캐시에 주소가 없다면 DNS 서버에 조회를 요청해요.',
    code: 'example.com → 93.184.215.14',
  },
  TCP: {
    title: '연결을 만드는 TCP',
    description:
      'IP 주소를 찾으면 서버와 TCP 연결을 맺습니다. 데이터를 순서대로 보내고, 빠진 데이터는 다시 전송할 수 있는 기반을 만들어요.',
    code: 'SYN → SYN-ACK → ACK',
  },
  TLS: {
    title: '연결을 보호하는 TLS',
    description:
      'HTTPS에서는 TLS 핸드셰이크로 서버의 신원을 확인하고 암호화에 사용할 키를 합의합니다. 이후 HTTP 데이터가 암호화된 연결을 통해 전달돼요.',
    code: 'HTTPS = HTTP over TLS',
  },
  HTTP: {
    title: '문서를 요청하는 HTTP',
    description:
      '브라우저가 서버에 문서를 요청합니다. 서버는 상태 코드와 응답 본문을 보내고, 브라우저는 받은 HTML을 해석하기 시작해요.',
    code: 'GET / HTTP/1.1',
  },
}
type Concept = keyof typeof concepts
const palette = [
  ['Action', '#202024', '주요 행동', 'bg-[var(--gg-action)]'],
  ['Accent', '#087F73', '선택 · 연결', 'bg-[var(--gg-accent)]'],
  ['Ink', '#18181B', '본문 · 제목', 'bg-[var(--gg-text)]'],
  ['Muted', '#61616B', '보조 설명', 'bg-[var(--gg-muted)]'],
  ['Ground', '#FAFAFA', '작업 공간', 'bg-[var(--gg-ground)]'],
  ['Surface', '#FFFFFF', '읽기 영역', 'bg-white'],
  ['Selection', '#EDF8F5', '선택한 내용', 'bg-[var(--gg-selection)]'],
]

type ArrowProps = { back?: boolean }

function Arrow({ back = false }: ArrowProps) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
      className={back ? 'rotate-180' : ''}
    >
      <path d="M5 12h14m-6-6 6 6-6 6" />
    </svg>
  )
}

type GraphProps = { selected: Concept | null; onSelect: (value: Concept) => void }

function Graph({ selected, onSelect }: GraphProps) {
  return (
    <div className="gg-graph relative min-h-[330px] overflow-hidden rounded-lg border border-[var(--gg-border)]">
      <div className="absolute inset-x-5 top-5 flex items-center justify-between text-xs text-[var(--gg-muted)]">
        <span>이 대화의 개념</span>
        <span>4개 개념 · 예시</span>
      </div>
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 400 330"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M110 104 C110 160 290 140 290 180 M110 104 L110 250 M290 180 L110 250"
          fill="none"
          stroke="var(--gg-edge)"
          strokeWidth="1.5"
        />
      </svg>
      <span className="absolute top-[37%] left-[44%] bg-[var(--gg-ground)] px-2 text-[11px] text-[var(--gg-muted)]">
        requires
      </span>
      <span className="absolute top-[53%] left-[28%] bg-[var(--gg-ground)] px-2 text-[11px] text-[var(--gg-muted)]">
        uses
      </span>
      <span className="absolute top-[65%] left-[49%] bg-[var(--gg-ground)] px-2 text-[11px] text-[var(--gg-muted)]">
        uses
      </span>
      {(['HTTP', 'TLS', 'TCP', 'DNS'] as Concept[]).map((name, index) => (
        <button
          key={name}
          onClick={() => onSelect(name)}
          aria-pressed={selected === name}
          aria-label={`${name} 설명 열기`}
          className={`gg-node gg-node-${index} absolute min-h-11 min-w-20 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${selected === name ? 'border-[var(--gg-accent)] bg-[var(--gg-accent)] text-white' : 'border-[var(--gg-border)] bg-white text-[var(--gg-text)] hover:border-[var(--gg-accent)]'}`}
        >
          {name}
        </button>
      ))}
      <p className="absolute inset-x-5 bottom-4 text-center text-xs text-[var(--gg-muted)]">
        개념을 누르면 연결된 설명이 열려요
      </p>
    </div>
  )
}

function WorkspaceExample() {
  const [selected, setSelected] = useState<Concept | null>(null)
  const [question, setQuestion] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const paragraphRef = useRef<HTMLElement>(null)
  function handleSelect(value: Concept) {
    setSelected(value)
    requestAnimationFrame(() => paragraphRef.current?.focus({ preventScroll: true }))
  }
  return (
    <div className="overflow-hidden rounded-lg border border-[var(--gg-border)] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--gg-border)] px-6 py-4">
        <span className="text-sm font-semibold">브라우저에서 웹 페이지까지</span>
        <span className="rounded-md bg-[var(--gg-ground)] px-2.5 py-1 text-xs text-[var(--gg-muted)]">
          예시 대화
        </span>
      </div>
      <div className="grid lg:grid-cols-[1.15fr_1fr]">
        <div className="flex min-w-0 flex-col border-b border-[var(--gg-border)] lg:border-r lg:border-b-0">
          <div className="min-h-[300px] flex-1 p-6 sm:p-8">
            {selected ? (
              <article
                ref={paragraphRef}
                tabIndex={-1}
                className="gg-wiki outline-none"
                aria-label={`${selected} 위키 설명`}
              >
                <button
                  onClick={() => setSelected(null)}
                  className="mb-6 flex min-h-8 items-center gap-2 text-sm text-[var(--gg-muted)]"
                >
                  <Arrow back /> 대화로 돌아가기
                </button>
                <div className="mb-4 flex items-center gap-2 text-xs text-[var(--gg-accent)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-current" /> 연결된 위키 · {selected}
                </div>
                <h3 className="text-xl font-semibold tracking-tight">{concepts[selected].title}</h3>
                <p className="mt-4 rounded-lg bg-[var(--gg-selection)] p-4 text-[15px] leading-7">
                  {concepts[selected].description}
                </p>
                <code className="mt-4 block text-xs text-[var(--gg-muted)]">
                  {concepts[selected].code}
                </code>
              </article>
            ) : (
              <>
                <p className="mb-7 text-lg leading-8 font-semibold">
                  브라우저에 주소를 입력하면
                  <br />
                  무슨 일이 일어나?
                </p>
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[var(--gg-accent)]">
                  <LogoMark small /> GraphGrep
                </div>
                <p className="max-w-[65ch] text-[15px] leading-7">
                  먼저 DNS로 서버의 주소를 찾고, 연결을 맺은 뒤 문서를 요청해요. HTTP/1.1을 사용하는
                  HTTPS 연결을 예로 살펴볼게요.
                </p>
                <p className="mt-4 text-[15px] leading-7 text-[var(--gg-muted)]">
                  TCP는 데이터를 전달하고, TLS는 연결을 보호해요. 그래프에서 각 개념을 눌러 정리된
                  설명을 확인해 보세요.
                </p>
              </>
            )}
          </div>
          <form
            className="px-6 pb-6 sm:px-8"
            onSubmit={(event) => {
              event.preventDefault()
              if (question.trim()) dialogRef.current?.showModal()
            }}
          >
            <div className="flex items-end gap-2 rounded-lg border border-[var(--gg-border)] p-2 focus-within:border-[var(--gg-accent)]">
              <textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                aria-label="기술 질문"
                placeholder="궁금한 기술 개념을 질문해 보세요"
                rows={2}
                className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1 text-sm leading-6 outline-none"
              />
              <button
                aria-label="질문 전송"
                disabled={!question.trim()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--gg-action)] text-white disabled:cursor-not-allowed disabled:bg-[var(--gg-border)] disabled:text-[var(--gg-muted)]"
              >
                <span className="-rotate-90">
                  <Arrow />
                </span>
              </button>
            </div>
            <p className="mt-2 text-xs text-[var(--gg-muted)]">질문을 보내려면 로그인이 필요해요</p>
          </form>
        </div>
        <div className="flex flex-col justify-center bg-[var(--gg-ground)] p-6 sm:p-8">
          <Graph selected={selected} onSelect={handleSelect} />
          <p className="mt-4 text-xs leading-5 text-[var(--gg-muted)]">
            HTTP/1.1 + TLS 예시 관계입니다. DNS는 주소 조회를 맡는 별도 개념으로 표시했어요.
          </p>
        </div>
      </div>
      <dialog
        ref={dialogRef}
        className="gg-dialog m-auto w-[calc(100%-32px)] max-w-md rounded-xl bg-white p-7 text-[var(--gg-text)] backdrop:bg-black/35"
      >
        <h3 className="text-xl font-semibold">로그인하고 질문을 이어가세요</h3>
        <p className="mt-3 text-sm leading-6 text-[var(--gg-muted)]">
          실제 서비스에서는 로그인 후 질문을 전송해요. 지금은 화면 검토용 시제품으로, 인증과 AI
          호출은 연결하지 않았습니다.
        </p>
        <Button disabled className="mt-6 w-full">
          Google로 계속하기 · 준비 중
        </Button>
        <form method="dialog" className="mt-2">
          <Button variant="quiet" className="w-full">
            체험으로 돌아가기
          </Button>
        </form>
      </dialog>
    </div>
  )
}

type LogoMarkProps = { small?: boolean }

function LogoMark({ small = false }: LogoMarkProps) {
  return (
    <svg
      width={small ? 17 : 25}
      height={small ? 17 : 25}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
    >
      <path d="M7 7h14L7 21h14" stroke="currentColor" strokeWidth="2" />
      <circle cx="7" cy="7" r="3" fill="currentColor" />
      <circle cx="21" cy="7" r="3" fill="currentColor" />
      <circle cx="7" cy="21" r="3" fill="currentColor" />
      <circle cx="21" cy="21" r="3" fill="currentColor" />
    </svg>
  )
}

export default function DesignSystemPreview() {
  const [activeTab, setActiveTab] = useState('대화')
  return (
    <div className="gg-system gg-modern min-h-screen bg-[var(--gg-ground)] text-[var(--gg-text)]">
      <a
        href="#preview"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-4"
      >
        본문으로 건너뛰기
      </a>
      <header className="border-b border-[var(--gg-border)] bg-white">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-6 py-5 sm:px-10">
          <a
            href="/design-system"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight"
          >
            <span className="text-[var(--gg-accent)]">
              <LogoMark />
            </span>
            GraphGrep
          </a>
          <span className="text-xs text-[var(--gg-muted)]">
            디자인 시스템{' '}
            <span className="ml-2 rounded border border-[var(--gg-border)] px-2 py-1">v0.2</span>
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-[1240px] px-6 py-10 sm:px-10 sm:py-14">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="text-3xl leading-tight font-medium tracking-tight break-keep sm:text-[40px]">
              명확하게 읽고, 가볍게 탐색하기.
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-7 text-[var(--gg-muted)]">
              중성적인 바탕, 선명한 글자, 필요한 곳에만 쓰는 색.
              <br />
              홈에 적용하기 전, 대화·그래프·위키에서 확인하는 새 시각 스타일입니다.
            </p>
          </div>
          <nav
            className="flex gap-5 text-sm text-[var(--gg-muted)]"
            aria-label="디자인 시스템 섹션"
          >
            <a href="#preview">화면 예시</a>
            <a href="#foundations">기본 스타일</a>
            <a href="#components">컴포넌트</a>
          </nav>
        </div>
        <section id="preview" className="scroll-mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">실제 화면에서 확인하기</h2>
            <span className="text-xs text-[var(--gg-muted)]">
              노드를 눌러보세요 · 인증과 AI 호출 없는 시제품
            </span>
          </div>
          <WorkspaceExample />
        </section>
        <section id="foundations" className="mt-16 scroll-mt-6">
          <div className="mb-6 border-b border-[var(--gg-border)] pb-5">
            <h2 className="text-2xl font-semibold tracking-tight">색상</h2>
            <p className="mt-2 text-sm text-[var(--gg-muted)]">
              주요 동작은 차콜, 선택과 연결은 청록. 배경에는 색조를 더하지 않습니다.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3 lg:grid-cols-7">
            {palette.map(([name, hex, role, color]) => (
              <div key={name}>
                <div className={`h-20 rounded-md border border-black/5 ${color}`} />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-1 text-xs">
                  <strong>{name}</strong>
                  <code className="text-[var(--gg-muted)]">{hex}</code>
                </div>
                <p className="mt-1 text-xs text-[var(--gg-muted)]">{role}</p>
              </div>
            ))}
          </div>
          <div className="mt-12 grid gap-8 border-t border-[var(--gg-border)] pt-8 md:grid-cols-[1fr_2fr]">
            <div>
              <h3 className="text-lg font-semibold">타이포그래피</h3>
              <p className="mt-3 text-sm leading-6 text-[var(--gg-muted)]">
                Pretendard를 사용합니다.
                <br />
                코드에만 고정폭 글꼴을 적용하고,
                <br />
                본문은 충분한 행간을 확보합니다.
              </p>
            </div>
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <p className="text-[28px] font-medium tracking-tight break-keep">
                  흩어진 개념이 연결되는 순간
                </p>
                <code className="shrink-0 text-xs text-[var(--gg-muted)]">28 / 500</code>
              </div>
              <div className="flex items-center justify-between gap-4">
                <p className="text-base leading-7">대화에서 배운 내용을, 다음 질문의 출발점으로.</p>
                <code className="shrink-0 text-xs text-[var(--gg-muted)]">16 / 400</code>
              </div>
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs text-[var(--gg-muted)]">
                  원본 대화에서 설명을 다시 확인할 수 있어요.
                </p>
                <code className="shrink-0 text-xs text-[var(--gg-muted)]">12 / 400</code>
              </div>
            </div>
          </div>
        </section>
        <section
          id="components"
          className="mt-16 scroll-mt-6 border-t border-[var(--gg-border)] pt-8"
        >
          <h2 className="text-2xl font-semibold tracking-tight">컴포넌트와 상태</h2>
          <div className="mt-7 grid gap-10 md:grid-cols-2">
            <div>
              <h3 className="mb-4 text-sm font-semibold">행동의 우선순위</h3>
              <div className="flex flex-wrap gap-3">
                <Button
                  onClick={() => document.querySelector<HTMLTextAreaElement>('textarea')?.focus()}
                >
                  질문하기 <Arrow />
                </Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    document.getElementById('preview')?.scrollIntoView({ behavior: 'instant' })
                  }
                >
                  예시 보기
                </Button>
                <Button disabled>전송 대기</Button>
              </div>
              <p className="mt-4 text-xs leading-5 text-[var(--gg-muted)]">
                주요 행동 하나를 강조하고 보조 행동은 테두리로 구분합니다.
              </p>
            </div>
            <div>
              <h3 className="mb-4 text-sm font-semibold">현재 위치와 상태</h3>
              <div
                className="flex gap-5 border-b border-[var(--gg-border)]"
                role="tablist"
                aria-label="화면 전환 예시"
              >
                {['대화', '그래프', '위키'].map((tab) => (
                  <button
                    key={tab}
                    role="tab"
                    id={`tab-${tab}`}
                    aria-selected={tab === activeTab}
                    tabIndex={tab === activeTab ? 0 : -1}
                    onKeyDown={(event) => {
                      const tabs = ['대화', '그래프', '위키']
                      let nextIndex = tabs.indexOf(activeTab)
                      if (event.key === 'ArrowRight') nextIndex = (nextIndex + 1) % tabs.length
                      else if (event.key === 'ArrowLeft')
                        nextIndex = (nextIndex + tabs.length - 1) % tabs.length
                      else if (event.key === 'Home') nextIndex = 0
                      else if (event.key === 'End') nextIndex = tabs.length - 1
                      else return
                      event.preventDefault()
                      setActiveTab(tabs[nextIndex])
                      document.getElementById(`tab-${tabs[nextIndex]}`)?.focus()
                    }}
                    aria-controls="tab-example"
                    onClick={() => setActiveTab(tab)}
                    className={`min-h-10 border-b-2 px-1 text-sm ${tab === activeTab ? 'border-[var(--gg-accent)] font-semibold text-[var(--gg-accent)]' : 'border-transparent text-[var(--gg-muted)]'}`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <p
                id="tab-example"
                role="tabpanel"
                aria-labelledby={`tab-${activeTab}`}
                className="mt-3 text-sm text-[var(--gg-muted)]"
              >
                {activeTab} 화면을 선택했어요.
              </p>
            </div>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg bg-[var(--gg-selection)] p-4 text-sm text-[var(--gg-accent)]">
              저장 완료 <span className="mt-1 block text-xs">변경 내용이 반영됐어요.</span>
            </div>
            <div className="rounded-lg bg-[var(--gg-warning-bg)] p-4 text-sm text-[var(--gg-warning)]">
              개념을 연결하고 있어요{' '}
              <span className="mt-1 block text-xs">대화는 계속 읽을 수 있어요.</span>
            </div>
            <div className="rounded-lg bg-[var(--gg-error-bg)] p-4 text-sm text-[var(--gg-error)]">
              답변을 가져오지 못했어요{' '}
              <span className="mt-1 block text-xs">같은 질문으로 다시 시도할 수 있어요.</span>
            </div>
          </div>
        </section>
        <footer className="mt-14 flex flex-wrap justify-between gap-3 border-t border-[var(--gg-border)] pt-6 text-xs leading-5 text-[var(--gg-muted)]">
          <span>GraphGrep · Modern workspace / v0.2</span>
          <span>검토용 스타일 · 홈과 로그인에는 아직 적용하지 않았습니다.</span>
        </footer>
      </main>
    </div>
  )
}
