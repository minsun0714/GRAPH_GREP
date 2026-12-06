'use client'
import Link from 'next/link'
import Button from '@/components/ui/Button'
import { ErrorToast } from '@/components/ui/Toast'
import Spinner from '@/components/ui/Spinner'
import { useGlobalGraph } from '@/hooks/useGlobalGraph'
import type { ConceptSelection, GlobalGraphAdapter } from '@/hooks/graph/contracts'
import KnowledgeGraph from './KnowledgeGraph'
import GlobalGraphSearch from './GlobalGraphSearch'
import GlobalConceptPanel from './GlobalConceptPanel'

type GlobalGraphProps = {
  compact?: boolean
  adapter?: GlobalGraphAdapter
  onOpenWiki?: (selection: ConceptSelection) => void
}
export default function GlobalGraph({ adapter, onOpenWiki, compact = false }: GlobalGraphProps) {
  const model = useGlobalGraph(adapter, onOpenWiki)
  const empty = model.graph && !model.graph.nodes.length && !model.loading && !model.error
  return (
    <main
      id="global-graph"
      tabIndex={-1}
      className="relative flex min-h-0 flex-1 flex-col bg-[var(--gg-ground)]"
    >
      <h1 className="sr-only">전체 지식 그래프</h1>
      <GlobalGraphSearch
        query={model.query}
        validQuery={model.validQuery}
        onQuery={model.handleQuery}
      />
      <div aria-live="polite" className="sr-only">
        {model.loading
          ? '그래프 갱신 중…'
          : `${model.graph?.nodes.length ?? 0}개 개념 · ${model.graph?.edges.length ?? 0}개 관계`}
      </div>
      <div className="absolute top-4 right-4 z-10 max-w-[calc(100%-5rem)]">
        <ErrorToast error={model.error} />
        {model.error && (
          <div className="rounded-xl border border-[var(--gg-border)] bg-white p-4 text-sm">
            {model.graph && !model.unauthorized && (
              <p role="status" className="mb-2 text-[var(--gg-muted)]">
                마지막으로 불러온 결과를 표시하고 있어요.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="quiet" onClick={model.handleRefresh}>
                다시 시도
              </Button>
              {model.unauthorized && (
                <Link href="/login?intent=restore&returnTo=%2Fgraph" className="underline">
                  다시 로그인
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
      <div className={`flex min-h-0 flex-1 flex-col ${compact ? '' : 'lg:flex-row'}`}>
        <div className="relative flex min-h-40 min-w-0 flex-1 flex-col">
          {model.canvasReady && model.graph && (
            <div
              className={`flex min-h-0 flex-1 flex-col ${model.graph.nodes.length ? '' : 'invisible'}`}
              inert={!model.graph.nodes.length || undefined}
              aria-hidden={!model.graph.nodes.length || undefined}
            >
              <KnowledgeGraph
                graph={model.graph}
                selectedId={model.selected?.id ?? null}
                onSelect={model.handleSelect}
                initialView={model.view.current}
                onViewChange={model.handleViewChange}
              />
            </div>
          )}
          {model.loading && !model.graph && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Spinner label="그래프를 불러오고 있어요…" />
            </div>
          )}
          {empty && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--gg-ground)] p-6 text-center">
              <h2 className="text-lg font-medium">
                {model.search ? '일치하는 개념이 없어요' : '아직 쌓인 개념이 없어요'}
              </h2>
              <p className="max-w-sm text-sm leading-7 text-[var(--gg-muted)]">
                {model.search
                  ? '다른 이름이나 별칭으로 검색해 보세요.'
                  : '대화를 시작하면 답변에서 정리된 개념들이 이곳에 모여요.'}
              </p>
              {model.search ? (
                <Button variant="secondary" onClick={() => model.handleQuery('')}>
                  전체 개념 보기
                </Button>
              ) : (
                <Link href="/chat" className="py-3 text-sm text-[var(--gg-accent)] underline">
                  새 대화 시작
                </Link>
              )}
            </div>
          )}
        </div>
        {model.selected && (
          <GlobalConceptPanel
            compact={compact}
            node={model.selected}
            detail={model.detail}
            error={model.detailError}
            onClose={model.handleClose}
            onRetry={model.handleDetailRetry}
            onOpenWiki={onOpenWiki}
          />
        )}
      </div>
    </main>
  )
}
