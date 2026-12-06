import type { GraphNode } from '@/hooks/graph/contracts'
type ConceptNodeProps = { concept: GraphNode; selected: boolean }
export default function ConceptNode({ concept, selected }: ConceptNodeProps) {
  return (
    <div
      className={`flex min-h-14 w-40 items-center justify-center rounded-xl border px-4 py-3 text-center ${selected ? 'border-[var(--gg-accent)] bg-[var(--gg-accent)] text-white' : 'border-[var(--gg-border)] bg-white text-[var(--gg-text)]'}`}
    >
      <span className="block text-base font-semibold wrap-anywhere">{concept.name}</span>
    </div>
  )
}
