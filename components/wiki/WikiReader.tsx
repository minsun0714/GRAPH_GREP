'use client'
import { useEffect, useRef } from 'react'
import ChatIcon from '@/components/chat/ChatIcon'
import Link from 'next/link'
import { useWikiLibraryContext } from '@/hooks/useWikiLibrary'
import { useWikiContext } from '@/hooks/useWikiContext'
import { useWikiReader } from '@/hooks/useWikiReader'
import { useWikiAnchor } from '@/hooks/useWikiAnchor'
import { useWikiSourceNavigation } from '@/hooks/useWikiSourceNavigation'
import type { WikiAdapter, WikiSelection } from '@/hooks/wiki/contracts'
import Select from '@/components/ui/Select'
import Button from '@/components/ui/Button'
import { ErrorToast, useToast } from '@/components/ui/Toast'
import Spinner from '@/components/ui/Spinner'
import WikiSections from './WikiSections'
import WikiSourceButton from './WikiSourceButton'
import WikiActions from './WikiActions'
import NodeDetailPanel from '@/components/graph/NodeDetailPanel'
import { graphApiAdapter } from '@/hooks/graph/apiAdapter'
import { useWikiNavigation } from '@/hooks/useWikiNavigation'
import WikiSource from './WikiSource'
type WikiReaderProps = {
  selection: WikiSelection
  adapter: WikiAdapter
  visible: boolean
  visit: number
  recoveryPath?: string
}
export default function WikiReader({
  selection,
  adapter,
  visible,
  visit,
  recoveryPath = '/wiki',
}: WikiReaderProps) {
  const wikiNavigation = useWikiNavigation()
  const { forgetConcept } = useWikiLibraryContext()
  const model = useWikiReader(selection, adapter)
  const { handleChooseSource } = useWikiContext()
  const ref = useWikiAnchor(
    model.wiki?.target.sectionKey,
    model.wiki?.revision,
    visible,
    visit,
    `${selection.conceptId}:${selection.sessionId ?? ''}`
  )
  const navigation = useWikiSourceNavigation(visit, ref, [
    ...(model.wiki?.sources ?? []),
    ...(model.wiki?.sections.flatMap((section) => section.sources) ?? []),
  ])
  const { show } = useToast()
  const prevJobStatus = useRef<string | null>(null)
  useEffect(() => {
    const status = model.job?.status ?? null
    if (status === 'completed' && prevJobStatus.current !== 'completed') {
      const message =
        model.job?.result === 'unchanged'
          ? '내용은 그대로 유지하고 출처를 연결했어요.'
          : '위키 정리를 마쳤어요.'
      show(message, 'info')
    }
    prevJobStatus.current = status
  }, [model.job?.status, model.job?.result, show])

  const wiki = model.wiki
  const sources = model.concept?.sources ?? wiki?.sources ?? []
  const selectedSource = sources.find((source) => source.sessionId === selection.sessionId)
  const failed = model.job?.status === 'failed'
  let action = wiki ? '선택한 대화로 보완하기' : '위키 만들기'
  if (model.busy) action = '위키 정리 중…'
  if (failed) action = '위키 다시 시도'
  return (
    <section aria-label="위키 읽기" className="relative flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col">
        {wikiNavigation.returnTo.startsWith('/chat/') &&
          wikiNavigation.returnTo.endsWith('?graph=1') && (
            <div className="border-gg-border hidden border-b px-4 py-2 md:block">
              <Button variant="quiet" onClick={wikiNavigation.handleClose}>
                <ChatIcon name="arrow-down" className="size-4 rotate-90" />
                대화 그래프로 돌아가기
              </Button>
            </div>
          )}
        <nav
          aria-label="위키 탐색"
          className="border-gg-border shrink-0 border-b px-4 py-3 md:px-8 md:py-3"
        >
          <div className="mx-auto grid max-w-3xl grid-cols-[1fr_auto] items-center gap-x-2 md:flex md:justify-between">
            <div className="col-start-1 row-start-1 flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
              <h2 className="min-w-0 flex-1 basis-48 text-2xl leading-9 font-semibold break-words">
                {wiki?.title ?? model.concept?.name ?? '개념 위키'}
              </h2>
              {wiki && (
                <time
                  dateTime={wiki.updatedAt}
                  aria-label={`마지막 정리 ${new Date(wiki.updatedAt).toLocaleDateString('ko-KR')}`}
                  className="text-gg-muted hidden shrink-0 text-xs leading-6 whitespace-nowrap md:block"
                >
                  {new Date(wiki.updatedAt).toLocaleDateString('ko-KR')} 정리
                </time>
              )}
            </div>
            <div className="col-span-2 col-start-1 row-start-2 flex items-center gap-2 md:ml-0">
              {wiki && (
                <time dateTime={wiki.updatedAt} className="text-gg-muted text-xs md:hidden">
                  {new Date(wiki.updatedAt).toLocaleDateString('ko-KR')} 정리
                </time>
              )}
              {wiki && (
                <WikiSourceButton
                  sources={
                    wiki.sourceState === 'none'
                      ? []
                      : [...wiki.sources, ...wiki.sections.flatMap((section) => section.sources)]
                  }
                  onSource={navigation.handleSource}
                />
              )}
            </div>
            <div className="col-start-2 row-start-1">
              {wiki && model.concept ? (
                <NodeDetailPanel
                  menuOnly
                  node={{ ...model.concept, position: null }}
                  sessionId={selection.sessionId ?? sources[0]?.sessionId ?? ''}
                  adapter={graphApiAdapter}
                  onClose={() => {
                    forgetConcept?.(selection.conceptId)
                    wikiNavigation.handleClose()
                  }}
                  renderActions={(edit, remove) => (
                    <WikiActions
                      adapter={adapter}
                      selection={selection}
                      sources={sources}
                      busy={model.busy || model.authExpired}
                      title={wiki.title}
                      onEditConcept={edit}
                      onDeleteConcept={remove}
                    />
                  )}
                />
              ) : wiki ? (
                <WikiActions
                  adapter={adapter}
                  selection={selection}
                  sources={sources}
                  busy={model.busy || model.authExpired}
                  title={wiki.title}
                />
              ) : null}
            </div>
          </div>
        </nav>
        <div
          ref={ref}
          tabIndex={-1}
          aria-label="위키 본문"
          className="relative min-h-0 flex-1 overflow-y-auto px-6 py-5 md:px-8 md:py-6"
        >
          <div className="mx-auto max-w-3xl">
            {wikiNavigation.returnTo.startsWith('/chat/') &&
              wikiNavigation.returnTo.endsWith('?graph=1') && (
                <div className="mb-4 md:hidden">
                  <Button variant="quiet" onClick={wikiNavigation.handleClose}>
                    <ChatIcon name="arrow-down" className="size-4 rotate-90" />
                    대화 그래프로 돌아가기
                  </Button>
                </div>
              )}

            {!!wiki?.tags?.length && (
              <ul
                aria-label="위키 주제"
                className="text-gg-muted mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-6"
              >
                {wiki.tags.map((tag, index) => (
                  <li key={tag.id} className="flex min-w-0 items-baseline gap-2">
                    {index > 0 && <span aria-hidden="true">·</span>}
                    <span className="wrap-anywhere">{tag.name}</span>
                  </li>
                ))}
              </ul>
            )}
            {model.loading && (
              <div className="flex justify-center py-6">
                <Spinner label="위키를 불러오고 있어요…" />
              </div>
            )}
            {model.missing && (
              <div className="mt-6">
                <p className="text-base leading-8">{model.concept?.description}</p>
                <p className="text-gg-muted mt-6 text-sm leading-7">
                  아직 위키가 없어요. 아래에서 출처 대화를 선택하면 배운 내용을 정리하고 출처와 함께
                  보관할 수 있어요.
                </p>
              </div>
            )}
            <div
              role="status"
              aria-live="polite"
              className="text-gg-muted text-sm leading-7 empty:hidden"
            >
              {model.generating &&
                '대화를 바탕으로 위키를 정리하고 있어요. 다른 페이지로 이동해도 작업은 계속돼요.'}
              {failed && '위키를 완성하지 못했어요. 기존 내용은 그대로예요. 다시 시도할 수 있어요.'}
            </div>
            {wiki && failed && (
              <Button
                variant="secondary"
                disabled={model.busy || model.authExpired}
                onClick={() => void model.handleGenerate()}
              >
                위키 다시 시도
              </Button>
            )}
            <ErrorToast error={model.error} />
            {model.error && (
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="quiet" onClick={model.handleReload}>
                  상태 다시 확인
                </Button>
                {model.authExpired && (
                  <Link
                    className="text-sm underline"
                    href={`/login?intent=restore&returnTo=${encodeURIComponent(recoveryPath)}`}
                  >
                    다시 로그인
                  </Link>
                )}
              </div>
            )}
            {selection.sessionId && model.missing && (
              <div className="mt-4">
                <p className="text-gg-muted text-sm">
                  선택한 출처: {selectedSource?.sessionTitle ?? '대화 확인 중…'}
                </p>
                <Button
                  className="mt-4"
                  variant={wiki ? 'secondary' : 'primary'}
                  disabled={model.busy || model.authExpired}
                  onClick={() => void model.handleGenerate()}
                >
                  {action}
                </Button>
              </div>
            )}
            {model.missing && (
              <section className="border-gg-border mt-6 rounded-xl border p-4">
                <h3 className="font-medium">출처 대화 선택</h3>
                {sources.length > 0 ? (
                  <div className="mt-3">
                    <Select
                      label="문단을 찾거나 보완할 대화"
                      value={selection.sessionId ?? ''}
                      options={sources.map((source) => ({
                        value: source.sessionId,
                        label: source.sessionTitle,
                      }))}
                      disabled={model.busy}
                      onValueChange={handleChooseSource}
                      placeholder="대화를 선택해 주세요"
                      allowClear
                      clearLabel="기본 문단 보기"
                    />
                    <p className="text-gg-muted mt-3 text-sm leading-6">
                      대화를 선택하면 관련 문단으로 이동해요. 내용은 보완 버튼을 눌러야 바뀌어요.
                    </p>
                  </div>
                ) : (
                  <p className="text-gg-muted mt-3 text-sm leading-7">
                    남아 있는 출처 대화가 없어요. 개념과 작성된 내용은 그대로 보관돼요.
                  </p>
                )}
              </section>
            )}
            {wiki?.sections.length === 0 && (
              <p className="text-gg-muted mt-8">
                아직 정리된 문단이 없어요. 제목 옆 위키 메뉴에서 내용을 보완할 수 있어요.
              </p>
            )}
            {wiki && <WikiSections sections={wiki.sections} />}
            {wiki && (
              <footer className="border-gg-border mt-12 border-t pt-6">
                <p className="text-gg-muted text-xs leading-6">
                  AI가 정리한 내용이에요. 중요한 내용은 원본 대화와 함께 확인해 주세요.
                </p>
              </footer>
            )}
          </div>
        </div>
      </div>
      {navigation.source && (
        <WikiSource source={navigation.source} onBack={navigation.handleBack} />
      )}
    </section>
  )
}
