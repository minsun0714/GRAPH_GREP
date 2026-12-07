import type { GraphNode } from '@/hooks/graph/contracts'
type ConceptNodeProps = {
  concept: GraphNode
  selected: boolean
  disabledReason?: string
  checked?: boolean
  selectionDisabled?: boolean
  onToggle?: (id: string) => void
}
export default function ConceptNode({
  concept,
  selected,
  checked,
  disabledReason,
  selectionDisabled,
  onToggle,
}: ConceptNodeProps) {
  return (
    <div
      className={`relative flex min-h-14 w-40 items-center justify-center rounded-md border px-4 py-3 text-center ${checked ? 'border-gg-accent bg-gg-accent text-gg-on-accent ring-2 ring-white/70' : selected ? 'border-gg-accent text-gg-text ring-gg-accent bg-gg-surface ring-2' : disabledReason ? 'border-gg-node-inactive-border text-gg-node-inactive-text bg-gg-node-inactive cursor-not-allowed' : concept.saved ? 'border-gg-saved bg-gg-saved-bg text-gg-text' : 'border-gg-border text-gg-text bg-gg-surface'}`}
    >
      {onToggle && (
        <label
          className={`nodrag nopan absolute inset-y-0 left-0 flex w-10 items-center justify-center ${disabledReason ? 'cursor-not-allowed' : 'cursor-pointer'}`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <input
            type="checkbox"
            aria-label={`${concept.name} 선택`}
            checked={Boolean(checked)}
            disabled={selectionDisabled || Boolean(disabledReason)}
            onChange={() => onToggle(concept.id)}
            title={disabledReason}
            className="size-4 cursor-pointer accent-[var(--gg-accent)] disabled:cursor-not-allowed disabled:opacity-40"
          />
        </label>
      )}
      <span className={onToggle ? 'min-w-0 pl-6' : 'min-w-0'}>
        <span className="block text-base font-bold wrap-anywhere">{concept.name}</span>
      </span>
    </div>
  )
}
