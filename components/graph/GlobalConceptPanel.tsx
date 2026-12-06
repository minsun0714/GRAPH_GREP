'use client'
import Link from 'next/link'
import Button from '@/components/ui/Button'
import { ErrorToast } from '@/components/ui/Toast'
import Spinner from '@/components/ui/Spinner'
import type { Concept, ConceptSelection, GraphNode } from '@/hooks/graph/contracts'

type GlobalConceptPanelProps = {
  compact?: boolean
  node: GraphNode
  detail: Concept | null
  error: string
  onClose: () => void
  onRetry: () => void
  onOpenWiki?: (selection: ConceptSelection) => void
}
export default function GlobalConceptPanel({
  node,
  compact = false,
  detail,
  error,
  onClose,
  onRetry,
  onOpenWiki,
}: GlobalConceptPanelProps) {
  return (
    <section
      aria-label="선택한 개념"
      className={`max-h-[40dvh] shrink-0 overflow-y-auto border-t border-[var(--gg-border)] bg-white p-5 ${compact ? '' : 'lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 text-lg font-semibold wrap-anywhere">{node.name}</h2>
        <Button variant="quiet" onClick={onClose} className="shrink-0">
          선택 닫기
        </Button>
      </div>
      <p className="mt-3 text-sm leading-7 wrap-anywhere whitespace-pre-wrap">
        {node.description || '등록된 개념 설명이 없어요.'}
      </p>
      {!node.wikiTarget && (
        <p className="mt-3 text-sm text-[var(--gg-muted)]">아직 작성된 위키가 없어요.</p>
      )}
      <h3 className="mt-6 text-sm font-semibold">출처 대화</h3>
      {!detail && !error && (
        <div className="mt-4 flex justify-center">
          <Spinner size="sm" label="출처를 불러오고 있어요…" />
        </div>
      )}
      <ErrorToast error={error} />
      {error && (
        <div className="mt-3">
          <Button variant="quiet" onClick={onRetry}>
            출처 다시 불러오기
          </Button>
        </div>
      )}
      {detail?.sources.length === 0 && (
        <p className="mt-3 text-sm leading-6 text-[var(--gg-muted)]">
          남아 있는 출처 대화가 없어요. 개념과 관계는 그래프에 보존돼요.
        </p>
      )}
      <ul className="mt-2 divide-y divide-[var(--gg-border)]">
        {detail?.sources.map((source) => (
          <li key={`${source.sessionId}:${source.messageId ?? ''}`} className="py-2">
            <Link
              href={`/chat/${encodeURIComponent(source.sessionId)}`}
              prefetch={false}
              className="block py-2 text-sm wrap-anywhere text-[var(--gg-accent)] underline underline-offset-4"
            >
              {source.sessionTitle}
            </Link>
            {onOpenWiki && (
              <Button
                variant="quiet"
                onClick={() =>
                  onOpenWiki({
                    conceptId: node.id,
                    sessionId: source.sessionId,
                    wikiTarget: node.wikiTarget,
                  })
                }
              >
                {node.wikiTarget ? '이 출처의 위키 읽기' : '이 출처로 위키 만들기'}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
