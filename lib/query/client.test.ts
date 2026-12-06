import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient, queryKeys } from './client'
import { QueryObserver } from '@tanstack/react-query'

const clients: ReturnType<typeof createQueryClient>[] = []
function setup() {
  const client = createQueryClient()
  clients.push(client)
  return client
}
afterEach(() => {
  clients.forEach((client) => client.clear())
  clients.length = 0
})
describe('query cache lifecycle', () => {
  it('deduplicates concurrent requests and isolates account providers', async () => {
    const first = setup()
    const second = setup()
    const queryFn = vi.fn(async () => ['private'])
    await Promise.all([
      first.fetchQuery({ queryKey: queryKeys.sessions, queryFn }),
      first.fetchQuery({ queryKey: queryKeys.sessions, queryFn }),
    ])
    expect(queryFn).toHaveBeenCalledOnce()
    expect(second.getQueryData(queryKeys.sessions)).toBeUndefined()
  })
  it('invalidates every graph affected by shared concept edits', async () => {
    const client = setup()
    client.setQueryData(queryKeys.graph('a'), { revision: '1' })
    client.setQueryData(queryKeys.graph('b'), { revision: '1' })
    await client.invalidateQueries({ queryKey: queryKeys.graphs })
    expect(client.getQueryState(queryKeys.graph('a'))?.isInvalidated).toBe(true)
    expect(client.getQueryState(queryKeys.graph('b'))?.isInvalidated).toBe(true)
  })
  it('retains graph data when refresh fails', async () => {
    const client = setup()
    const graph = { revision: '1', nodes: [], edges: [], extractions: [] }
    client.setQueryData(queryKeys.graph('a'), graph)
    await expect(
      client.fetchQuery({
        queryKey: queryKeys.graph('a'),
        staleTime: 0,
        retry: false,
        queryFn: async () => {
          throw new Error('offline')
        },
      })
    ).rejects.toThrow('offline')
    expect(client.getQueryData(queryKeys.graph('a'))).toEqual(graph)
  })
  it('cancels reads when the last observer unmounts', async () => {
    const client = setup()
    let signal: AbortSignal | undefined
    const observer = new QueryObserver(client, {
      queryKey: queryKeys.graph('a'),
      queryFn: (context) => {
        signal = context.signal
        return new Promise<never>(() => {})
      },
    })
    const unsubscribe = observer.subscribe(() => {})
    unsubscribe()
    expect(signal?.aborted).toBe(true)
  })
  it('never retries authentication errors', async () => {
    const client = setup()
    const queryFn = vi.fn(async () => {
      throw Object.assign(new Error('unauthorized'), { status: 401 })
    })
    await expect(client.fetchQuery({ queryKey: queryKeys.sessions, queryFn })).rejects.toThrow(
      'unauthorized'
    )
    expect(queryFn).toHaveBeenCalledOnce()
  })
})
