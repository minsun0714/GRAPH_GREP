'use client'
import { useMemo, useState } from 'react'
import MessageBubble from '@/components/chat/MessageBubble'
import WikiSections from '@/components/wiki/WikiSections'
import KnowledgeGraph from '@/components/graph/KnowledgeGraph'
import type { Graph, GraphEdge } from '@/hooks/graph/contracts'
import type { GraphView } from '@/hooks/graph/layout'
import examples from './examples.json'

export type LandingExampleData = (typeof examples)[number]
export type ExampleTab = 'chat' | 'wiki' | 'graph'

// Relations follow the same contract and labels as saved product graphs.
const relations: Record<string, [number, number, GraphEdge['label']][]> = {
  rag: [
    [0, 1, 'uses'],
    [1, 2, 'uses'],
    [0, 3, 'uses'],
  ],
  embedding: [
    [0, 1, 'enables'],
    [0, 2, 'uses'],
    [3, 0, 'uses'],
  ],
  tools: [
    [0, 1, 'uses'],
    [0, 2, 'requires'],
    [3, 0, 'uses'],
  ],
  idem: [
    [1, 0, 'requires'],
    [0, 2, 'enables'],
    [0, 3, 'uses'],
  ],
  lock: [
    [0, 1, 'is-a'],
    [0, 2, 'uses'],
    [0, 3, 'uses'],
  ],
  loop: [
    [0, 1, 'uses'],
    [0, 2, 'uses'],
    [0, 3, 'enables'],
  ],
  cache: [
    [0, 1, 'uses'],
    [0, 2, 'enables'],
    [3, 0, 'uses'],
  ],
  index: [
    [1, 0, 'uses'],
    [2, 0, 'is-a'],
    [0, 3, 'uses'],
  ],
  closure: [
    [0, 1, 'requires'],
    [0, 2, 'uses'],
    [3, 0, 'uses'],
  ],
  back: [
    [0, 1, 'uses'],
    [2, 0, 'uses'],
    [0, 3, 'is-a'],
  ],
}

export default function LandingExample({
  example,
  tab,
}: {
  example: LandingExampleData
  tab: ExampleTab
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const [view, setView] = useState<GraphView | undefined>()
  const graph = useMemo<Graph>(
    () => ({
      revision: `landing-${example.id}`,
      extractions: [],
      nodes: [example.name, ...example.related].map((name, index) => ({
        id: `${example.id}-${index}`,
        name,
        description: index === 0 ? example.definition : example.relations[index - 1],
        position: index === 0 ? { x: 0, y: 110 } : { x: 220, y: (index - 1) * 110 },
        wikiTarget: null,
      })),
      edges: relations[example.id].map(([source, target, label], index) => ({
        id: `${example.id}-edge-${index}`,
        source: `${example.id}-${source}`,
        target: `${example.id}-${target}`,
        label,
        direction: 'directed',
        sourceType: 'extracted',
      })),
    }),
    [example]
  )
  const node = graph.nodes.find((item) => item.id === selected)
  if (tab === 'chat') {
    const language = ['closure', 'loop'].includes(example.id)
      ? 'javascript'
      : ['index', 'lock'].includes(example.id)
        ? 'sql'
        : 'text'
    return (
      <div aria-label="예시 대화">
        <MessageBubble role="user" content={example.question} />
        <MessageBubble
          role="assistant"
          content={`${example.answer}\n\n\`\`\`${language}\n${example.evidence}\n\`\`\``}
        />
        <MessageBubble role="user" content={example.second} />
      </div>
    )
  }
  if (tab === 'wiki')
    return (
      <article aria-label="예시 위키">
        <h2 className="text-2xl font-semibold">{example.name}</h2>
        <WikiSections
          sections={[
            { stableKey: `${example.id}-definition`, heading: '개념', content: example.definition },
            {
              stableKey: `${example.id}-application`,
              heading: '업무에 적용하기',
              content: example.note,
            },
          ]}
        />
        <p className="text-gg-muted mt-8 text-xs">대화에서 선택해 저장한 위키 예시예요.</p>
      </article>
    )
  return (
    <div
      className="landing-graph-frame"
      onKeyDown={(event) => {
        if (event.key === 'Escape') setSelected(null)
      }}
    >
      <KnowledgeGraph
        showControls={false}
        graph={graph}
        selectedId={selected}
        onSelect={(id) => setSelected((current) => (current === id ? null : id))}
        initialView={view}
        onViewChange={setView}
      />
      <p role="status" className="landing-graph-description">
        {node
          ? `${node.name}: ${node.description}`
          : '노드를 눌러 설명과 연결된 개념을 살펴보세요.'}
      </p>
    </div>
  )
}
