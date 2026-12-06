import ChatIcon from '@/components/chat/ChatIcon'

type SidebarFrameProps = { expanded: boolean }
function SidebarFrame({ expanded }: SidebarFrameProps) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--gg-border)] bg-white">
      <div className="min-w-[640px]">
        <header className="flex h-16 border-b border-[var(--gg-border)]">
          <div
            className={`flex shrink-0 items-center justify-between gap-4 px-4 ${expanded ? 'w-60 border-r border-[var(--gg-border)] bg-[var(--gg-ground)]' : 'w-52'}`}
          >
            <span className="text-xl font-bold tracking-tight">GraphGrep.</span>
            <span
              aria-label={expanded ? '대화 목록 접기 시안' : '대화 목록 펼치기 시안'}
              className="flex size-11 shrink-0 items-center justify-center rounded-lg text-[var(--gg-muted)]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <path d="M9 4v16" />
                <path d={expanded ? 'm16 9-3 3 3 3' : 'm13 9 3 3-3 3'} />
              </svg>
            </span>
          </div>
          <div className="flex flex-1 items-center gap-1 px-4 text-sm font-semibold">
            <span className="rounded-lg bg-[var(--gg-selection)] px-4 py-3 text-[var(--gg-accent)]">
              대화
            </span>
            <span className="px-3 text-[var(--gg-muted)]">전체 그래프</span>
            <span className="px-3 text-[var(--gg-muted)]">내 위키</span>
          </div>
        </header>
        <div className="flex h-[480px]">
          {expanded && (
            <aside className="w-60 shrink-0 border-r border-[var(--gg-border)] bg-[var(--gg-ground)] p-3">
              <div
                aria-label="새 대화 버튼 시안"
                className="mb-3 flex h-11 items-center justify-center rounded-lg border border-[var(--gg-border)] bg-white"
              >
                <ChatIcon name="plus" />
              </div>
              {['포트포워딩 이해하기', 'React 상태와 렌더링', 'HTTP와 HTTPS의 차이'].map(
                (title, index) => (
                  <div
                    key={title}
                    className={`flex min-h-12 items-center justify-between gap-2 rounded-lg px-3 text-sm ${index === 0 ? 'bg-[var(--gg-selection)] font-medium' : ''}`}
                  >
                    <span className="truncate">{title}</span>
                    <span aria-hidden="true" className="text-xl text-[var(--gg-muted)]">
                      ⋮
                    </span>
                  </div>
                )
              )}
            </aside>
          )}
          <section className="flex min-w-0 flex-1 flex-col">
            <h3 className="border-b border-[var(--gg-border)] px-6 py-6 text-sm font-semibold">
              포트포워딩 이해하기
            </h3>
            <div className="flex-1 space-y-5 px-6 py-7 text-sm leading-7">
              <p className="ml-auto max-w-72 rounded-xl bg-[var(--gg-ground)] px-4 py-3">
                포트포워딩은 언제 필요한가요?
              </p>
              <p className="font-semibold text-[var(--gg-accent)]">GraphGrep</p>
              <p>
                외부에서 공유기 안쪽의 특정 기기에 접속해야 할 때 사용해요. 요청을 어느 기기로
                전달할지 정하는 설정입니다.
              </p>
            </div>
            <div className="mx-5 mb-5 rounded-xl border border-[var(--gg-border)] px-4 py-4 text-sm text-[var(--gg-muted)]">
              궁금한 개념을 질문해 보세요
              <div className="mt-6 text-right text-[var(--gg-accent)]">↑ 전송</div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
export default function SidebarLayoutPreview() {
  return (
    <main className="gg-system min-h-dvh bg-[var(--gg-ground)] p-6 md:p-8">
      <h1 className="text-2xl font-semibold">사이드바 배치 비교</h1>
      <p className="mt-2 text-sm text-[var(--gg-muted)]">
        검토용 정적 시안 · 실제 대화 화면은 변경하지 않았습니다.
      </p>
      <div className="mt-8 grid gap-8 xl:grid-cols-2">
        <section aria-label="펼친 상태">
          <h2 className="mb-3 font-semibold">펼친 상태</h2>
          <SidebarFrame expanded />
        </section>
        <section aria-label="접힌 상태">
          <h2 className="mb-3 font-semibold">접힌 상태</h2>
          <SidebarFrame expanded={false} />
        </section>
      </div>
      <p className="mt-5 text-sm leading-7 text-[var(--gg-muted)]">
        접기 버튼은 로고 줄에 배치합니다. 펼쳤을 때 로고 영역과 목록의 배경·오른쪽 경계를 맞추고,
        접으면 빈 레일 없이 본문을 넓힙니다.
      </p>
    </main>
  )
}
