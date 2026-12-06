'use client'
import { useGraphSelection } from '@/hooks/useGraphSelection'
import Link from 'next/link'
import { useSessionGraph } from '@/hooks/useSessionGraph'
import { graphApiAdapter } from '@/hooks/graph/apiAdapter'
import type { ConceptSelection, GraphAdapter } from '@/hooks/graph/contracts'
import type { GraphView } from '@/hooks/graph/layout'
import WikiCreateAction from '@/components/wiki/WikiCreateAction'
import Button from '@/components/ui/Button'
import { ErrorToast } from '@/components/ui/Toast'
import KnowledgeGraph from './KnowledgeGraph'
import NodeDetailPanel from './NodeDetailPanel'

type SessionGraphProps = {
  sessionId: string
  enabled: boolean
  refreshKey: string
  adapter?: GraphAdapter
  initialView?: GraphView
  onViewChange: (view: GraphView) => void
  onOpenWiki?: (selection: ConceptSelection) => void
}
export default function SessionGraph({
  sessionId,
  enabled,
  refreshKey,
  adapter = graphApiAdapter,
  initialView,
  onViewChange,
  onOpenWiki,
}: SessionGraphProps) {
  const model = useSessionGraph(sessionId, enabled, refreshKey, adapter)
  const { selected, showDetails, handleDetails, handleSelect, handleClose } = useGraphSelection(
    model.graph,
    sessionId,
    onOpenWiki
  )
  const pending =
    model.graph?.extractions.filter((e) => e.status === 'pending' || e.status === 'running') ?? []
  const failed = model.graph?.extractions.filter((e) => e.status === 'failed') ?? []
  return (
    <section
      aria-label="세션 그래프"
      className="flex h-full min-h-0 flex-col bg-[var(--gg-ground)]"
    >
      <div className="shrink-0 px-5 pt-5 pb-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">이 대화의 개념</h2>
          <span className="text-xs text-[var(--gg-muted)]">{model.graph?.nodes.length ?? 0}개</span>
        </div>
        <p className="mt-2 text-xs leading-5 text-[var(--gg-muted)]">
          연결을 따라 살펴보고, 개념을 눌러 자세히 읽어보세요.
        </p>
      </div>
      <ErrorToast error={model.error} />
      {failed.map((extraction) => (
        <ErrorToast key={extraction.id} error="개념 추출에 실패했어요. 기존 그래프는 그대로예요." />
      ))}
      <div aria-live="polite" className="max-h-44 shrink-0 overflow-y-auto px-5 text-sm leading-6">
        {pending.length > 0 && (
          <p className="mb-3 rounded-lg bg-[#fbf0db] px-3 py-2 text-[#805b19]">
            대화에서 개념을 정리하고 있어요. ({pending.length}건)
          </p>
        )}
        {failed.map((extraction, index) => (
          <div key={extraction.id} className="mb-3">
            <Button
              variant="quiet"
              disabled={model.retrying.includes(extraction.id)}
              onClick={() => void model.handleRetry(extraction.id)}
            >
              {model.retrying.includes(extraction.id)
                ? '재시도 요청 중…'
                : `추출 다시 시도${failed.length > 1 ? ` (${index + 1}/${failed.length})` : ''}`}
            </Button>
          </div>
        ))}
        {model.error && (
          <div className="mb-3 flex flex-wrap gap-2">
            <Button variant="quiet" onClick={() => void model.handleRefresh()}>
              그래프 다시 불러오기
            </Button>
            {model.error.includes('로그인') && (
              <Link
                href={`/login?intent=restore&returnTo=${encodeURIComponent(`/chat/${sessionId}`)}`}
                className="text-sm underline"
              >
                다시 로그인
              </Link>
            )}
          </div>
        )}
      </div>
      {model.loading && (
        <div
          role="status"
          className="flex flex-1 items-center justify-center p-6 text-sm text-[var(--gg-muted)]"
        >
          저장된 그래프를 불러오고 있어요…
        </div>
      )}
      {!model.loading && !model.graph?.nodes.length && (
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <h3 className="text-lg font-medium">아직 연결된 개념이 없어요</h3>
          <p className="mt-3 max-w-xs text-sm leading-7 text-[var(--gg-muted)]">
            답변이 완성되면 개념과 관계를 정리해 이곳에 보여드려요.
          </p>
        </div>
      )}
      {Boolean(model.graph?.nodes.length) && model.graph && (
        <KnowledgeGraph
          graph={model.graph}
          selectedId={selected?.id ?? null}
          onSelect={handleSelect}
          initialView={initialView}
          onViewChange={onViewChange}
        />
      )}
      {selected && onOpenWiki && (
        <div className="shrink-0 border-t border-[var(--gg-border)] px-5 py-2">
          {!selected.wikiTarget && (
            <>
              <p className="py-2 text-sm leading-6">
                {selected.description || '아직 작성된 위키가 없어요.'}
              </p>
              <WikiCreateAction
                key={selected.id}
                selection={{ conceptId: selected.id, sessionId }}
              />
            </>
          )}
          <Button variant="quiet" aria-expanded={showDetails} onClick={handleDetails}>
            개념 정보 관리
          </Button>
        </div>
      )}
      {selected && (!onOpenWiki || showDetails) && (
        <NodeDetailPanel
          key={selected.id}
          node={selected}
          sessionId={sessionId}
          adapter={adapter}
          onClose={handleClose}
        />
      )}
    </section>
  )
}
