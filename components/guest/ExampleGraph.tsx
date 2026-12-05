'use client'
import { example } from '@/lib/guest/example'
type ExampleGraphProps = { selectedId?: string; onSelect: (id: string) => void }
export default function ExampleGraph({ selectedId, onSelect }: ExampleGraphProps) {
  return (
    <section aria-label="예시 지식 그래프" className="flex h-full flex-col">
      <div className="border-b border-[var(--gg-border)] p-6">
        <h2 className="font-semibold">대화에서 연결된 개념</h2>
        <p className="mt-1 text-sm text-[var(--gg-muted)]">
          개념을 선택하면 예시 위키의 설명이 열려요.
        </p>
      </div>
      <div className="gg-graph relative min-h-96 flex-1">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute h-full w-full"
        >
          <defs>
            <marker
              id="arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M0 0 10 5 0 10" fill="#859b90" />
            </marker>
          </defs>
          {example.edges.map((edge) => {
            const source = example.concepts.find((c) => c.id === edge.source)!
            const target = example.concepts.find((c) => c.id === edge.target)!
            return (
              <line
                key={edge.source}
                x1={source.x}
                y1={source.y}
                x2={target.x}
                y2={target.y - 5}
                stroke="#859b90"
                strokeWidth="0.4"
                markerEnd="url(#arrow)"
              />
            )
          })}
        </svg>
        {example.concepts.map((concept) => (
          <button
            key={concept.id}
            onClick={() => onSelect(concept.id)}
            aria-label={`${concept.name} 설명 열기`}
            aria-pressed={selectedId === concept.id}
            style={{ left: `${concept.x}%`, top: `${concept.y}%` }}
            className={`absolute min-h-12 min-w-24 -translate-x-1/2 -translate-y-1/2 rounded-lg border px-4 font-semibold ${selectedId === concept.id ? 'border-[var(--gg-accent)] bg-[var(--gg-accent)] text-white' : 'border-[var(--gg-border)] bg-white text-[var(--gg-text)] hover:border-[var(--gg-accent)]'}`}
          >
            {concept.name}
          </button>
        ))}
      </div>
      <ul
        aria-label="개념 간 관계"
        className="space-y-2 border-t border-[var(--gg-border)] p-6 text-sm text-[var(--gg-muted)]"
      >
        {example.edges.map((edge) => (
          <li key={edge.source}>
            <span className="font-medium text-[var(--gg-text)]">
              {edge.source.toUpperCase()} → {edge.target.toUpperCase()}
            </span>{' '}
            · {edge.label}
          </li>
        ))}
      </ul>
    </section>
  )
}
