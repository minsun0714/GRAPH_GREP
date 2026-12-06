import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphController } from './controller'
import { createMockGraphAdapter } from './mockAdapter'
import type { Graph } from './contracts'
const graph: Graph = {
  revision: '1',
  nodes: [{ id: 'c', name: 'React', description: '', position: null, wikiTarget: null }],
  edges: [],
  extractions: [
    { id: 'e', sessionId: 's', assistantMessageId: 'a', status: 'running', errorCode: null },
  ],
}
let controllers: GraphController[] = []
beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  controllers.forEach((c) => c.stop())
  controllers = []
  vi.useRealTimers()
})
const tick = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}
function setup() {
  const adapter = createMockGraphAdapter({ s: graph })
  const fetch = vi.spyOn(adapter, 'graph')
  const controller = new GraphController(adapter, 's')
  controllers.push(controller)
  return { adapter, fetch, controller }
}
describe('graph polling with replaceable adapter', () => {
  it('polls pending/running every two seconds, pauses hidden, immediately resumes', async () => {
    const { controller, fetch } = setup()
    controller.start(true)
    await tick()
    expect(fetch).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1999)
    expect(fetch).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetch).toHaveBeenCalledTimes(2)
    controller.setVisible(false)
    await vi.advanceTimersByTimeAsync(6000)
    expect(fetch).toHaveBeenCalledTimes(2)
    controller.setVisible(true)
    await tick()
    expect(fetch).toHaveBeenCalledTimes(3)
  })
  it('keeps nodes on extraction failure and stops polling until manual retry', async () => {
    const { controller, fetch, adapter } = setup()
    fetch.mockResolvedValue({
      ...graph,
      extractions: [{ ...graph.extractions[0], status: 'failed' }],
    })
    controller.start(true)
    await tick()
    await vi.advanceTimersByTimeAsync(6000)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(controller.getSnapshot().graph?.nodes).toEqual(graph.nodes)
    vi.spyOn(adapter, 'retry').mockResolvedValue({ ...graph.extractions[0], status: 'pending' })
    fetch.mockResolvedValue({ ...graph, revision: '2' })
    await controller.retry('e')
    expect(adapter.retry).toHaveBeenCalledOnce()
    expect(controller.getSnapshot().graph?.nodes).toEqual(graph.nodes)
  })
  it('retains the snapshot when a network refresh fails', async () => {
    const { controller, fetch } = setup()
    controller.start(true)
    await tick()
    fetch.mockRejectedValue(new Error('offline'))
    await controller.refresh()
    expect(controller.getSnapshot().graph?.nodes).toEqual(graph.nodes)
    expect(controller.getSnapshot().error).not.toBe('')
  })
  it('ignores old in-flight responses after pause even if adapter ignores AbortSignal', async () => {
    const { controller, fetch } = setup()
    let finish: (value: Graph) => void = () => {}
    fetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    controller.start(true)
    controller.setVisible(false)
    finish(graph)
    await tick()
    expect(controller.getSnapshot().graph).toBeNull()
  })
  it('reuses the idempotency key after ambiguous retry failure and blocks double clicks', async () => {
    const { controller, fetch, adapter } = setup()
    fetch.mockResolvedValue({
      ...graph,
      extractions: [{ ...graph.extractions[0], status: 'failed' }],
    })
    controller.start(true)
    await tick()
    const retry = vi.spyOn(adapter, 'retry').mockRejectedValue(new Error('lost response'))
    await Promise.all([controller.retry('e'), controller.retry('e')])
    expect(retry).toHaveBeenCalledTimes(1)
    await controller.retry('e')
    expect(retry.mock.calls[0][1]).toBe(retry.mock.calls[1][1])
  })
})
