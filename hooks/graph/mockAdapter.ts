import { type GraphAdapter, type Graph, type Concept } from './contracts'
/** Explicit injection only. Never used as a production/network-error fallback. */
export function createMockGraphAdapter(seed: Record<string, Graph>): GraphAdapter {
  const graphs = structuredClone(seed)
  const detail = (id: string): Concept => {
    const node = Object.values(graphs)
      .flatMap((g) => g.nodes)
      .find((n) => n.id === id)
    if (!node) throw new Error('Missing mock concept')
    return { ...node, sources: [] }
  }
  return {
    async graph(id) {
      return structuredClone(graphs[id] ?? { revision: '0', nodes: [], edges: [], extractions: [] })
    },
    async concept(id) {
      return detail(id)
    },
    async update(id, input) {
      for (const graph of Object.values(graphs)) {
        graph.nodes = graph.nodes.map((n) => (n.id === id ? { ...n, ...input } : n))
        graph.revision += '-edit'
      }
      return detail(id)
    },
    async remove(id) {
      for (const graph of Object.values(graphs)) {
        graph.nodes = graph.nodes.filter((n) => n.id !== id)
        graph.edges = graph.edges.filter((e) => e.source !== id && e.target !== id)
        graph.revision += '-delete'
      }
    },
    async retry(id) {
      const extraction = Object.values(graphs)
        .flatMap((g) => g.extractions)
        .find((e) => e.id === id)
      if (!extraction) throw new Error('Missing mock extraction')
      extraction.status = 'pending'
      return structuredClone(extraction)
    },
  }
}
