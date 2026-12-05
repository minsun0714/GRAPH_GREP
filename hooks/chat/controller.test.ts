import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Generation, Message, Session } from '@/types/api'
import type { ChatAdapter, PendingRequest, StreamEvent } from './contracts'
import { ChatController } from './controller'

const session: Session = {
  id: 's',
  title: '테스트',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  activeGenerationId: null,
  lastGenerationId: 'g',
}
const question: Message = {
  id: 'u',
  sessionId: 's',
  role: 'user',
  content: '질문',
  createdAt: '2026-01-01',
}
const generation: Generation = {
  id: 'g',
  sessionId: 's',
  userMessageId: 'u',
  assistantMessageId: null,
  status: 'streaming',
  errorCode: null,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
}
function adapter(): ChatAdapter {
  return {
    sessions: vi.fn(async () => ({ data: [session], page: { nextCursor: null } })),
    session: vi.fn(async () => session),
    rename: vi.fn(async () => session),
    remove: vi.fn(async () => {}),
    messages: vi.fn(async () => ({ data: [question], page: { nextCursor: null } })),
    generation: vi.fn(async () => generation),
    cancel: vi.fn(async () => ({ ...generation, status: 'cancelled' as const })),
    draft: vi.fn(async () => null),
    send: vi.fn(async () => null),
  }
}
let controllers: ChatController[] = []
beforeEach(() => {
  vi.useFakeTimers()
  const memory = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => memory.set(key, value),
    removeItem: (key: string) => memory.delete(key),
  })
  vi.stubGlobal('window', { dispatchEvent: vi.fn() })
})
afterEach(() => {
  controllers.forEach((controller) => controller.dispose())
  controllers = []
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
function controller(api: ChatAdapter) {
  const instance = new ChatController(api, 'owner')
  controllers.push(instance)
  return instance
}
const tick = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve()
}

describe('chat controller with replaceable adapter (no real API)', () => {
  it('persists ambiguous requests and reuses the same UUID across reload', async () => {
    const api = adapter()
    api.send = vi.fn(async () => {
      throw new Error('offline')
    })
    const first = controller(api)
    await first.load('new')
    first.setQuestion('new', '질문')
    await first.send('new')
    expect(first.state('new').phase).toBe('unconfirmed')
    const key = first.state('new').pending?.key
    const reloaded = controller(api)
    await reloaded.load('new')
    await reloaded.retry('new')
    expect(reloaded.state('new').pending?.key).toBe(key)
    expect(api.send).toHaveBeenCalledTimes(2)
  })
  it('keeps streaming state in its own session on navigation and recovers on EOF', async () => {
    const api = adapter()
    let emit: (event: StreamEvent) => void = () => {}
    let end: () => void = () => {}
    api.send = vi.fn(async (_request: PendingRequest, callback: (event: StreamEvent) => void) => {
      emit = callback
      await new Promise<void>((resolve) => {
        end = resolve
      })
      throw new Error('disconnected')
    })
    const chat = controller(api)
    await chat.load('new')
    chat.setQuestion('new', '질문')
    const sending = chat.send('new')
    emit({ event: 'accepted', data: { sessionId: 's', generationId: 'g', userMessageId: 'u' } })
    chat.setScope('another')
    emit({ event: 'delta', data: { generationId: 'g', seq: 1, text: '부분' } })
    expect(chat.state('s').partial).toBe('부분')
    expect(chat.state('another').partial).toBe('')
    end()
    await sending
    await tick()
    expect(chat.state('s').phase).toBe('recovering')
    expect(api.generation).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2000)
    expect(api.generation).toHaveBeenCalledTimes(2)
  })
  it('restores failed generation after reload and retries without duplicating the user question', async () => {
    const api = adapter()
    api.generation = vi.fn(async () => ({ ...generation, status: 'failed' as const }))
    const chat = controller(api)
    await chat.load('s')
    expect(chat.state('s').phase).toBe('failed')
    await chat.retry('s')
    const sent = vi.mocked(api.send).mock.calls[0][0]
    expect(sent.body).toEqual({ sessionId: 's', retryOfGenerationId: 'g' })
    expect(chat.state('s').messages).toHaveLength(1)
  })
  it('a completed cancellation race retains the persisted answer', async () => {
    const api = adapter()
    const completed: Generation = { ...generation, status: 'completed', assistantMessageId: 'a' }
    api.cancel = vi.fn(async () => completed)
    const chat = controller(api)
    await chat.load('s')
    api.generation = vi.fn(async () => completed)
    api.messages = vi.fn(async () => ({
      data: [
        question,
        { ...question, id: 'a', role: 'assistant' as const, content: '저장된 답변' },
      ],
      page: { nextCursor: null },
    }))
    await chat.cancel('s')
    await tick()
    expect(chat.state('s').phase).toBe('ready')
    expect(chat.state('s').messages.at(-1)?.content).toBe('저장된 답변')
  })
  it('a replay response resolves the actual generation instead of appending another question', async () => {
    const api = adapter()
    api.send = vi.fn(async () => ({ ...generation, status: 'completed' as const }))
    api.generation = vi.fn(async () => ({ ...generation, status: 'completed' as const }))
    const chat = controller(api)
    await chat.load('new')
    chat.setQuestion('new', '질문')
    await chat.send('new')
    await tick()
    expect(chat.state('s').messages).toHaveLength(1)
    expect(chat.state('s').phase).toBe('ready')
    expect(chat.state('new').pending).toBeNull()
  })
})
