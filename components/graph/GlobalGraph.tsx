'use client'
import { useEffect, useRef, useState } from 'react'
import TopicSelect from '@/components/tags/TopicSelect'
import Link from 'next/link'
import Button from '@/components/ui/Button'
import { ErrorToast } from '@/components/ui/Toast'
import Spinner from '@/components/ui/Spinner'
import { useGlobalGraph } from '@/hooks/useGlobalGraph'
import type { ConceptSelection, GlobalGraphAdapter } from '@/hooks/graph/contracts'
import KnowledgeGraph from './KnowledgeGraph'
import GlobalGraphSearch from './GlobalGraphSearch'
import ConceptCard from './ConceptCard'

type GlobalGraphProps = {
  compact?: boolean
  adapter?: GlobalGraphAdapter
  onOpenWiki?: (selection: ConceptSelection) => void
}
export default function GlobalGraph({ adapter, onOpenWiki }: GlobalGraphProps) {
  const model = useGlobalGraph(adapter)
  const canvas = useRef<HTMLDivElement>(null)
  const [bounds, setBounds] = useState<{ width: number; height: number } | null>(null)
  useEffect(() => {
    const element = canvas.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0)
        setBounds((current) =>
          current?.width === width && current.height === height ? current : { width, height }
        )
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const empty = model.graph && !model.graph.nodes.length && !model.loading && !model.error
  return (
    <main
      id="global-graph"
      tabIndex={-1}
      className="bg-gg-canvas relative flex min-h-0 flex-1 flex-col"
      onKeyDownCapture={(event) => {
        if (
          event.key === 'Escape' &&
          model.selected &&
          !(event.target as HTMLElement).closest('details[open], dialog')
        ) {
          event.preventDefault()
          event.stopPropagation()
          const selectedId = model.selected.id
          model.handleClose()
          requestAnimationFrame(() =>
            canvas.current
              ?.querySelector<HTMLElement>('[data-id="' + CSS.escape(selectedId) + '"]')
              ?.focus()
          )
        }
      }}
    >
      <h1 className="sr-only">전체 지식 그래프</h1>
      <GlobalGraphSearch
        query={model.query}
        validQuery={model.validQuery}
        onQuery={model.handleQuery}
      />
      <div className="absolute top-4 right-4 left-[4.5rem] z-20">
        <TopicSelect dark />
      </div>
      <div aria-live="polite" className="sr-only">
        {model.loading
          ? '그래프 갱신 중…'
          : `${model.graph?.nodes.length ?? 0}개 개념 · ${model.graph?.edges.length ?? 0}개 관계`}
      </div>
      <div className="absolute top-20 right-4 z-10 max-w-[calc(100%-5rem)]">
        <ErrorToast error={model.error} />
        {model.error && (
          <div className="border-gg-border bg-gg-surface rounded-xl border p-4 text-sm">
            {model.graph && !model.unauthorized && (
              <p role="status" className="text-gg-muted mb-2">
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
      <div className="flex min-h-0 flex-1 flex-col">
        <div
          ref={canvas}
          className="relative flex min-h-40 min-w-0 flex-1 flex-col"
          onPointerDownCapture={(event) => {
            if (!(event.target as HTMLElement).closest('.react-flow__node')) {
              model.handleClose()
            }
          }}
        >
          {bounds && model.canvasReady && model.graph && (
            <div
              className={`flex min-h-0 flex-1 flex-col ${model.graph.nodes.length ? '' : 'invisible'}`}
              inert={!model.graph.nodes.length || undefined}
              aria-hidden={!model.graph.nodes.length || undefined}
            >
              <KnowledgeGraph
                graph={model.graph}
                layoutBounds={bounds}
                selectedId={model.selected?.id ?? null}
                onSelect={model.handleSelect}
                detail={
                  model.selected ? (
                    <ConceptCard
                      node={{ ...model.selected, saved: true }}
                      onClose={model.handleClose}
                      onOpenWiki={() =>
                        onOpenWiki?.({
                          conceptId: model.selected!.id,
                          wikiTarget: model.selected!.wikiTarget,
                        })
                      }
                    />
                  ) : undefined
                }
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
            <div className="bg-gg-ground absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <h2 className="text-lg font-medium">
                {model.search || model.tag ? '일치하는 개념이 없어요' : '아직 추가한 개념이 없어요'}
              </h2>
              <p className="text-gg-muted max-w-sm text-sm leading-7">
                {model.search || model.tag
                  ? '다른 검색어나 주제로 찾아보세요.'
                  : '대화의 그래프에서 남기고 싶은 개념을 선택해 추가해 보세요.'}
              </p>
              {model.search || model.tag ? (
                <Button variant="secondary" onClick={model.clearFilters}>
                  전체 개념 보기
                </Button>
              ) : (
                <Link href="/chat" className="text-gg-accent py-3 text-sm underline">
                  새 대화 시작
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
