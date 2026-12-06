'use client'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { GraphNode } from '@/hooks/graph/contracts'
import type { GraphView } from '@/hooks/graph/layout'
import { useWikiReader } from '@/hooks/useWikiReader'
import { wikiApiAdapter } from '@/hooks/wiki/apiAdapter'
import { graphApiAdapter } from '@/hooks/graph/apiAdapter'
import Button from '@/components/ui/Button'
import NodeDetailPanel from './NodeDetailPanel'

export default function ConceptPopover({
  node,
  sessionId,
  container,
  view,
  onClose,
  onOpenWiki,
  onAdd,
  adding,
}: {
  node: GraphNode
  sessionId?: string
  container: RefObject<HTMLDivElement | null>
  view?: GraphView
  onClose: () => void
  onOpenWiki: () => void
  onAdd?: () => Promise<void>
  adding?: boolean
}) {
  const panel = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ left: 12, top: 12 })
  const [sourceId, setSourceId] = useState('')
  const selectedSource = sessionId || sourceId || undefined
  const model = useWikiReader({ conceptId: node.id, sessionId: selectedSource }, wikiApiAdapter)
  useLayoutEffect(() => {
    const root = container.current
    const element = panel.current
    const anchor = root?.querySelector<HTMLElement>(`[data-id="${CSS.escape(node.id)}"]`)
    if (!root || !element || !anchor) return
    function place() {
      const bounds = root!.getBoundingClientRect()
      const target = anchor!.getBoundingClientRect()
      const box = element!.getBoundingClientRect()
      let left = target.right - bounds.left + 12
      if (left + box.width > bounds.width - 12) left = target.left - bounds.left - box.width - 12
      if (left < 12) left = (bounds.width - box.width) / 2
      let top = target.top - bounds.top
      if (bounds.width < 640) top = target.bottom - bounds.top + 12
      setPosition({
        left: Math.max(12, left),
        top: Math.max(12, Math.min(top, bounds.height - box.height - 12)),
      })
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(root)
    observer.observe(element)
    return () => observer.disconnect()
  }, [container, node.id, view])
  useEffect(() => {
    panel.current?.focus()
  }, [])
  const processing =
    model.busy || node.knowledgeStatus === 'pending' || node.knowledgeStatus === 'running'
  const ready = Boolean(node.wikiTarget || model.wiki)
  return (
    <div
      ref={panel}
      tabIndex={-1}
      role="dialog"
      aria-label={`${node.name} 개념`}
      data-concept-popover
      style={position}
      className="text-gg-text absolute z-20 max-h-[calc(100%-1.5rem)] w-80 max-w-[calc(100%-1.5rem)] overflow-auto rounded-xl bg-white p-5 shadow-xl"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <h3 className="pt-2 text-lg font-semibold wrap-anywhere">{node.name}</h3>
        <NodeDetailPanel
          menuOnly
          node={node}
          sessionId={selectedSource ?? ''}
          adapter={graphApiAdapter}
          onClose={onClose}
        />
      </div>
      <p className="text-sm leading-6 wrap-anywhere whitespace-pre-wrap">
        {node.description || '등록된 개념 설명이 없어요.'}
      </p>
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
  )
}
