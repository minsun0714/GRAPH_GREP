'use client'
import { useState } from 'react'
import type { GraphNode } from '@/hooks/graph/contracts'
import { useWikiReader } from '@/hooks/useWikiReader'
import { wikiApiAdapter } from '@/hooks/wiki/apiAdapter'
import { graphApiAdapter } from '@/hooks/graph/apiAdapter'
import Button from '@/components/ui/Button'
import NodeDetailPanel from './NodeDetailPanel'

export default function ConceptCard({
  node,
  sessionId,
  onClose,
  onOpenWiki,
  onAdd,
  adding,
}: {
  node: GraphNode
  sessionId?: string
  onClose: () => void
  onOpenWiki: () => void
  onAdd?: () => Promise<void>
  adding?: boolean
}) {
  const [sourceId, setSourceId] = useState('')
  const selectedSource = sessionId || sourceId || undefined
  const model = useWikiReader({ conceptId: node.id, sessionId: selectedSource }, wikiApiAdapter)
  const processing =
    model.busy || node.knowledgeStatus === 'pending' || node.knowledgeStatus === 'running'
  const ready = Boolean(node.wikiTarget || model.wiki)
  return (
    <div
      role="region"
      aria-label={`${node.name} 개념`}
      data-concept-card
      className="text-gg-text border-gg-accent bg-gg-surface w-[280px] rounded-xl border-2 p-4 text-left"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <h3 className="pt-2 text-lg font-semibold wrap-anywhere">{node.name}</h3>
        <div
          className="nodrag nopan"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') event.stopPropagation()
          }}
        >
          <NodeDetailPanel
            menuOnly
            node={node}
            sessionId={selectedSource ?? ''}
            adapter={graphApiAdapter}
            onClose={onClose}
          />
        </div>
      </div>
      <p className="line-clamp-3 text-sm leading-6 wrap-anywhere whitespace-pre-wrap">
        {node.description || '등록된 개념 설명이 없어요.'}
      </p>
      <div
        className="nodrag nopan nowheel"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') event.stopPropagation()
        }}
      >
        {model.error && (
          <div role="alert" className="text-gg-error mt-3 text-sm">
            {model.error}
            <Button variant="quiet" onClick={model.handleReload}>
              다시 확인
            </Button>
          </div>
        )}
        {node.saved && processing && (
          <p role="status" className="text-gg-muted mt-4 text-sm">
            위키를 정리하고 있어요. 닫아도 계속 진행돼요.
          </p>
        )}
        {!node.saved ? (
          <div className="mt-5">
            <Button className="w-full" disabled={adding} onClick={() => void onAdd?.()}>
              {adding ? '추가 중…' : '내 지식에 추가'}
            </Button>
            {ready && (
              <Button variant="quiet" className="mt-2 w-full" onClick={onOpenWiki}>
                위키 읽기
              </Button>
            )}
          </div>
        ) : ready ? (
          <Button className="mt-5 w-full" onClick={onOpenWiki}>
            위키 읽기
          </Button>
        ) : (
          <>
            {!sessionId &&
              !processing &&
              !model.loading &&
              !model.error &&
              (model.concept?.sources.length ? (
                <label className="mt-4 block text-sm">
                  정리할 대화
                  <select
                    aria-label="정리할 대화"
                    value={sourceId}
                    onChange={(event) => setSourceId(event.target.value)}
                    className="border-gg-border mt-2 min-h-11 w-full rounded-lg border px-3"
                  >
                    <option value="">출처를 선택하세요</option>
                    {Array.from(
                      new Map(
                        model.concept.sources.map((source) => [source.sessionId, source])
                      ).values()
                    ).map((source) => (
                      <option key={source.sessionId} value={source.sessionId}>
                        {source.sessionTitle}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p className="text-gg-muted mt-4 text-sm">
                  연결된 대화가 없어 위키를 정리할 수 없어요.
                </p>
              ))}
            <Button
              className="mt-5 w-full"
              disabled={
                !selectedSource ||
                model.loading ||
                processing ||
                model.authExpired ||
                Boolean(model.error)
              }
              onClick={() => void model.handleGenerate()}
            >
              {processing ? '위키 정리 중…' : '위키 생성 재시도'}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
