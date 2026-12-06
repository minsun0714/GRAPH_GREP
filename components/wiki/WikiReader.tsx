'use client'
import Link from 'next/link'
import { useWikiReader } from '@/hooks/useWikiReader'
import { useWikiAnchor } from '@/hooks/useWikiAnchor'
import { useWikiSourceNavigation } from '@/hooks/useWikiSourceNavigation'
import type { WikiAdapter, WikiSelection } from '@/hooks/wiki/contracts'
import Button from '@/components/ui/Button'
import MarkdownMessage from '@/components/chat/MarkdownMessage'
import WikiSources from './WikiSources'
import WikiSource from './WikiSource'
type WikiReaderProps = {
  selection: WikiSelection
  adapter: WikiAdapter
  visible: boolean
  visit: number
  onClose: () => void
  onList: () => void
}
export default function WikiReader({
  selection,
  adapter,
  visible,
  visit,
  onClose,
  onList,
}: WikiReaderProps) {
  const model = useWikiReader(selection, adapter)
  const ref = useWikiAnchor(model.wiki?.target.sectionKey, model.wiki?.revision, visible, visit)
  const navigation = useWikiSourceNavigation(visit, ref)
  const wiki = model.wiki
  const failed = model.job?.status === 'failed'
  let action = wiki ? '이 대화로 보완하기' : '위키 만들기'
  if (model.busy) action = '위키 정리 중…'
  if (failed) action = '위키 다시 시도'
  return (
    <section aria-label="위키 읽기" className="relative flex h-full min-h-0 flex-col">
      <div
        className={
          navigation.source
            ? 'invisible absolute inset-0 flex flex-col'
            : 'flex min-h-0 flex-1 flex-col'
        }
        inert={Boolean(navigation.source)}
      >
        <nav
          aria-label="위키 탐색"
          className="shrink-0 border-b border-[var(--gg-border)] px-6 py-3 md:px-8"
        >
          <div className="-ml-3 flex flex-wrap gap-2">
            <Button variant="quiet" onClick={onClose}>
              대화로 돌아가기
            </Button>
            <Button variant="quiet" onClick={onList}>
              내 위키
            </Button>
          </div>
          <h2 className="mt-2 text-xl leading-8 font-semibold break-words">
            {wiki?.title ?? model.concept?.name ?? '개념 위키'}
          </h2>
        </nav>
        <div
          ref={ref}
          tabIndex={-1}
          aria-label="위키 본문"
          className="relative min-h-0 flex-1 overflow-y-auto px-6 py-8 md:px-8"
        >
          <div className="mx-auto max-w-[70ch]">
            {model.loading && (
              <p role="status" className="text-[var(--gg-muted)]">
                위키를 불러오고 있어요…
              </p>
            )}
            {wiki && (
              <p className="mt-2 text-xs text-[var(--gg-muted)]">
                마지막 정리 {new Date(wiki.updatedAt).toLocaleDateString('ko-KR')}
              </p>
            )}
            {model.missing && (
              <div className="mt-6">
                <p className="text-base leading-8">{model.concept?.description}</p>
                <p className="mt-6 text-sm leading-7 text-[var(--gg-muted)]">
                  아직 위키가 없어요. 이 대화에서 배운 내용을 문단으로 정리하고 출처와 함께 보관할
                  수 있어요.
                </p>
              </div>
            )}
            <div
              role="status"
              aria-live="polite"
              className="mt-5 text-sm leading-7 text-[var(--gg-muted)]"
            >
              {model.busy &&
                '대화를 바탕으로 위키를 정리하고 있어요. 대화로 돌아가도 작업은 계속돼요.'}
              {model.job?.status === 'completed' &&
                (model.job.result === 'unchanged'
                  ? '내용은 그대로 유지하고 출처를 연결했어요.'
                  : '위키 정리를 마쳤어요.')}
              {failed && '위키를 완성하지 못했어요. 기존 내용은 그대로예요. 다시 시도할 수 있어요.'}
            </div>
            {model.error && (
              <div role="alert" className="mt-4 text-sm leading-7 text-[#a33c36]">
                <p>{model.error}</p>
                <Button variant="quiet" onClick={model.handleReload}>
                  상태 다시 확인
                </Button>
                {model.authExpired && (
                  <Link
                    className="underline"
                    href={`/login?intent=restore&returnTo=${encodeURIComponent(selection.sessionId ? `/chat/${selection.sessionId}` : '/chat')}`}
                  >
                    다시 로그인
                  </Link>
                )}
              </div>
            )}
            {selection.sessionId && (wiki || model.missing) && (
              <Button
                className="mt-4"
                variant={wiki ? 'secondary' : 'primary'}
                disabled={model.busy || model.authExpired}
                onClick={() => void model.handleGenerate()}
              >
                {action}
              </Button>
            )}
            {wiki && !selection.sessionId && (
              <p className="mt-4 text-sm text-[var(--gg-muted)]">
                내용을 보완하려면 관련 대화의 그래프에서 이 개념을 선택해 주세요.
              </p>
            )}
            {wiki?.sections.length === 0 && (
              <p className="mt-8 text-[var(--gg-muted)]">
                아직 정리된 문단이 없어요. 관련 대화에서 위키 만들기를 요청해 주세요.
              </p>
            )}
            {wiki?.sections.map((section) => (
              <section
                key={section.stableKey}
                data-section-key={section.stableKey}
                tabIndex={-1}
                aria-label={section.heading}
                className={`mt-10 scroll-mt-6 rounded-xl p-5 outline-offset-4 ${section.stableKey === wiki.target.sectionKey ? 'bg-[var(--gg-selection)]' : ''}`}
              >
                <h3 className="mb-4 text-xl leading-8 font-semibold">{section.heading}</h3>
                {section.stableKey === wiki.target.sectionKey && (
                  <p className="mb-4 text-xs font-medium text-[var(--gg-accent)]">
                    현재 선택한 관련 문단
                  </p>
                )}
                <div className="text-base leading-8 break-words">
                  <MarkdownMessage content={section.content} />
                </div>
                <WikiSources
                  sources={wiki.sourceState === 'none' ? [] : section.sources}
                  onSource={navigation.handleSource}
                />
              </section>
            ))}
            {wiki && (
              <footer className="mt-12 border-t border-[var(--gg-border)] pt-6">
                <h3 className="font-semibold">문서 출처</h3>
                <WikiSources
                  sources={wiki.sourceState === 'none' ? [] : wiki.sources}
                  onSource={navigation.handleSource}
                />
                <p className="mt-6 text-xs leading-6 text-[var(--gg-muted)]">
                  AI가 정리한 내용이에요. 중요한 내용은 원본 대화와 함께 확인해 주세요.
                </p>
              </footer>
            )}
          </div>
        </div>
      </div>
      {navigation.source && (
        <WikiSource
          source={navigation.source}
          onBack={navigation.handleBack}
          onClose={() => {
            navigation.handleBack()
            onClose()
          }}
        />
      )}
    </section>
  )
}
