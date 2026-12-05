import type { GraphNode } from '@/hooks/graph/contracts'
type ConceptNodeProps = { concept: GraphNode; selected: boolean }
export default function ConceptNode({ concept, selected }: ConceptNodeProps) {
  return (
    <div
      className={`w-44 rounded-xl border bg-white px-4 py-3 text-left ${selected ? 'border-[var(--gg-accent)] bg-[var(--gg-selection)]' : 'border-[var(--gg-border)]'}`}
    >
      <span className="block text-sm font-semibold wrap-anywhere">{concept.name}</span>
      <span className="mt-1 block text-xs text-[var(--gg-muted)]">
        {concept.wikiTarget ? '위키 연결됨' : '위키 없음'}
      </span>
    </div>
  )
}
