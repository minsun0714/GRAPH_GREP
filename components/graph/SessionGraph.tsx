'use client'
import type { ReactNode } from 'react'
import { useGraphSelection } from '@/hooks/useGraphSelection'
import Link from 'next/link'
import { useSessionGraph } from '@/hooks/useSessionGraph'
import { graphApiAdapter } from '@/hooks/graph/apiAdapter'
import type { ConceptSelection, GraphAdapter } from '@/hooks/graph/contracts'
import type { GraphView } from '@/hooks/graph/layout'
import WikiCreateAction from '@/components/wiki/WikiCreateAction'
import Button from '@/components/ui/Button'
import Spinner from '@/components/ui/Spinner'
import KnowledgeGraph from './KnowledgeGraph'
import NodeDetailPanel from './NodeDetailPanel'

type SessionGraphProps = {
  sessionId: string
  enabled: boolean
  refreshKey: string
  adapter?: GraphAdapter
  initialView?: GraphView
  onViewChange: (view: GraphView) => void
  selectionIds?: string[]
  detail?: ReactNode
  activeId?: string
  disabledReasons?: Record<string, string>
  selectionDisabled?: boolean
  onChoose?: (id: string) => void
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
  selectionIds,
  activeId,
  detail,
  selectionDisabled,
  disabledReasons,
  onChoose,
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
    <section aria-label="세션 그래프" className="bg-gg-ground flex h-full min-h-0 flex-col">
      {model.error && (
        <p role="alert" className="text-gg-error px-5 py-2 text-sm">
          {model.error}
        </p>
      )}
      {failed.length > 0 && (
        <p role="status" className="px-5 py-2 text-sm">
          정리하지 못한 답변 {failed.length}개가 있어요. 기존 그래프는 그대로예요.
        </p>
      )}
      <div aria-live="polite" className="max-h-44 shrink-0 overflow-y-auto px-5 text-sm leading-6">
        {pending.length > 0 && (
          <p className="bg-gg-warning-bg text-gg-warning mb-3 rounded-lg px-3 py-2">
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
        <div className="flex flex-1 items-center justify-center p-6">
          <Spinner label="저장된 그래프를 불러오고 있어요…" />
        </div>
      )}
      {!model.loading && !model.graph?.nodes.length && (
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <h3 className="text-lg font-medium">아직 연결된 개념이 없어요</h3>
          <p className="text-gg-muted mt-3 max-w-xs text-sm leading-7">
            대화 정리하기를 누르면 완료된 답변의 개념과 관계를 보여드려요.
          </p>
        </div>
      )}
      {Boolean(model.graph?.nodes.length) && model.graph && (
        <KnowledgeGraph
          graph={model.graph}
          detail={detail}
          selectedId={activeId ?? selected?.id ?? null}
          selectedIds={selectionIds}
          onToggle={onChoose}
          selectionDisabled={selectionDisabled}
          disabledReasons={disabledReasons}
          onSelect={(id) => {
            if (onChoose) {
              if (!selectionDisabled && !disabledReasons?.[id]) onChoose(id)
              return
            }
            const node = model.graph?.nodes.find((n) => n.id === id)
            if (node && onOpenWiki)
              onOpenWiki({ conceptId: id, sessionId, wikiTarget: node.wikiTarget })
            else handleSelect(id)
          }}
          initialView={initialView}
          onViewChange={onViewChange}
        />
      )}
      {selected && !selectionIds && onOpenWiki && (
        <div className="border-gg-border shrink-0 border-t px-5 py-2">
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
      {selected && !selectionIds && (!onOpenWiki || showDetails) && (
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
