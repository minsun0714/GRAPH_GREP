import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient, queryKeys } from '@/lib/query/client'
import { apiAdapter } from './apiAdapter'
import { createQueryChatAdapter } from './queryAdapter'
import type { Generation } from '@/types/api'

const client = createQueryClient()
afterEach(() => {
  client.clear()
  vi.restoreAllMocks()
})
describe('chat Query adapter', () => {
  it('deduplicates message reads and separates cursors', async () => {
    const messages = vi
      .spyOn(apiAdapter, 'messages')
      .mockResolvedValue({ data: [], page: { nextCursor: null } })
    const adapter = createQueryChatAdapter(client, apiAdapter)
    await Promise.all([adapter.messages('s'), adapter.messages('s')])
    expect(messages).toHaveBeenCalledOnce()
    await adapter.messages('s', 'older')
    expect(client.getQueryData(queryKeys.messages('s', 'older'))).toBeDefined()
    expect(messages).toHaveBeenLastCalledWith('s', 'older', expect.any(AbortSignal))
  })
  it('does not automatically replay an ambiguous stream POST', async () => {
    const send = vi.spyOn(apiAdapter, 'send').mockRejectedValue(new Error('offline'))
    const adapter = createQueryChatAdapter(client, apiAdapter)
    await expect(
      adapter.send(
        { key: 'same-idempotency-key', body: { userMessage: 'hello' } },
        () => {},
        new AbortController().signal
      )
    ).rejects.toThrow('offline')
    expect(send).toHaveBeenCalledOnce()
    expect(client.getMutationCache().getAll()[0].state.status).toBe('error')
  })
  it('updates the cached generation after cancellation', async () => {
    const generation: Generation = {
      id: 'g',
      sessionId: 's',
      userMessageId: 'u',
      assistantMessageId: null,
      status: 'cancelled',
      errorCode: null,
      createdAt: '',
      updatedAt: '',
    }
    vi.spyOn(apiAdapter, 'cancel').mockResolvedValue(generation)
    await createQueryChatAdapter(client, apiAdapter).cancel('g')
    expect(client.getQueryData(queryKeys.generation('g'))).toEqual(generation)
  })
})
