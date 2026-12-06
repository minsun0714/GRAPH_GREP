'use client'
import Link from 'next/link'
import Button from '@/components/ui/Button'
import { useGlobalGraph } from '@/hooks/useGlobalGraph'
import type { ConceptSelection, GlobalGraphAdapter } from '@/hooks/graph/contracts'
import KnowledgeGraph from './KnowledgeGraph'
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
      className="flex min-h-0 flex-1 flex-col bg-[var(--gg-ground)]"
    >
      <div className="shrink-0 border-b border-[var(--gg-border)] bg-white px-4 py-4 md:px-8">
        <p className="text-sm leading-6 text-[var(--gg-muted)]">
          여러 대화에서 쌓인 개념과 관계를 한곳에서 살펴보세요.
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 text-sm font-medium">
            개념 검색
            <input
              type="search"
              value={model.query}
              onChange={(event) => model.handleQuery(event.target.value)}
              placeholder="이름 또는 별칭으로 검색"
              aria-describedby="graph-search-help"
              aria-invalid={!model.validQuery}
              className="mt-2 block min-h-11 w-full rounded-lg border border-[var(--gg-border)] bg-white px-3 font-normal"
            />
          </label>
          {model.query && (
            <Button variant="quiet" onClick={() => model.handleQuery('')}>
              검색 지우기
            </Button>
          )}
          <Button variant="secondary" disabled={model.loading} onClick={model.handleRefresh}>
            새로고침
          </Button>
        </div>
        <p id="graph-search-help" className="mt-2 text-xs leading-5 text-[var(--gg-muted)]">
          {model.validQuery
            ? '검색한 개념과 그 사이의 관계만 보여드려요. 최대 100자.'
            : '검색어를 100자 이내로 줄여 주세요.'}
        </p>
      </div>
      <div aria-live="polite" className="shrink-0 px-4 py-3 text-sm md:px-8">
        {model.loading
          ? '그래프를 불러오고 있어요…'
          : `${model.graph?.nodes.length ?? 0}개 개념 · ${model.graph?.edges.length ?? 0}개 관계`}
        {model.error && (
          <div role="alert" className="mt-2">
            <p>{model.error}</p>
            {model.graph && <p>마지막으로 불러온 결과를 표시하고 있어요.</p>}
            <Button variant="quiet" onClick={model.handleRefresh}>
              다시 시도
            </Button>
            {model.unauthorized && (
              <Link href="/login?intent=restore&returnTo=%2Fgraph" className="underline">
                다시 로그인
              </Link>
            )}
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
