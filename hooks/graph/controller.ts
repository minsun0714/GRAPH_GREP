import type { Graph, GraphAdapter } from './contracts'
import { graphErrorMessage } from './apiAdapter'

export type GraphState = {
  graph: Graph | null
  loading: boolean
  error: string
  retrying: string[]
}
const INITIAL: GraphState = { graph: null, loading: true, error: '', retrying: [] }
export const GRAPH_CHANGED = 'graphgrep:graph-changed'
export function notifyGraphChanged(sessionId?: string) {
  window.dispatchEvent(new CustomEvent(GRAPH_CHANGED, { detail: sessionId }))
}
/** One session per controller. Abort + epoch guards also protect adapters ignoring abort. */
export class GraphController {
  private state: GraphState = INITIAL
  private listeners = new Set<() => void>()
  private timer: ReturnType<typeof setTimeout> | undefined
  private request: AbortController | undefined
  private epoch = 0
  private active = false
  private visible = false
  private retryKeys = new Map<string, string>()
  constructor(
    private adapter: GraphAdapter,
    private sessionId: string
  ) {}
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  getSnapshot = () => this.state
  getServerSnapshot = () => INITIAL
  private patch(value: Partial<GraphState>) {
    this.state = { ...this.state, ...value }
    for (const listener of this.listeners) listener()
  }
  start(visible: boolean) {
    this.active = true
    this.setVisible(visible)
  }
  stop() {
    this.active = false
    this.pause()
  }
  private pause() {
    clearTimeout(this.timer)
    this.request?.abort()
    this.epoch++
  }
  setVisible(visible: boolean) {
    this.visible = visible
    this.pause()
    if (visible && this.active) void this.refresh()
  }
  refresh = async () => {
    if (!this.active || !this.visible) return
    this.pause()
    const epoch = this.epoch
    const request = new AbortController()
    this.request = request
    try {
      const graph = await this.adapter.graph(this.sessionId, request.signal)
      if (epoch !== this.epoch || !this.active) return
      const unchanged = graph.revision === this.state.graph?.revision
      this.patch({ graph: unchanged ? this.state.graph : graph, loading: false, error: '' })
    } catch (error) {
      if (epoch !== this.epoch || request.signal.aborted) return
      this.patch({ loading: false, error: graphErrorMessage(error) })
    }
    if (epoch !== this.epoch || !this.active || !this.visible) return
    if (this.state.graph?.extractions.some((e) => e.status === 'pending' || e.status === 'running'))
      this.timer = setTimeout(() => void this.refresh(), 2000)
  }
  retry = async (id: string) => {
    if (this.state.retrying.includes(id)) return
    const extraction = this.state.graph?.extractions.find((e) => e.id === id)
    if (extraction?.status !== 'failed') return
    const key = this.retryKeys.get(id) ?? crypto.randomUUID()
    this.retryKeys.set(id, key)
    this.patch({ retrying: [...this.state.retrying, id], error: '' })
    try {
      const result = await this.adapter.retry(id, key)
      if (!this.active) return
      this.retryKeys.delete(id)
      if (this.state.graph)
        this.patch({
          graph: {
            ...this.state.graph,
            extractions: this.state.graph.extractions.map((e) => (e.id === id ? result : e)),
          },
        })
      await this.refresh()
    } catch (error) {
      if (this.active) {
        this.patch({ error: graphErrorMessage(error) })
        await this.refreshKeepingError()
      }
    } finally {
      if (this.active) this.patch({ retrying: this.state.retrying.filter((value) => value !== id) })
    }
  }
  private async refreshKeepingError() {
    const error = this.state.error
    await this.refresh()
    if (this.active && !this.state.error) this.patch({ error })
  }
}
