import type { Generation, Message, Session } from '@/types/api'
import type { ChatAdapter, ChatRequest, PendingRequest, StreamEvent } from './contracts'
import { ChatApiError, errorMessage } from './apiAdapter'
import { activeGeneration, readStored, recoverySchema, writeStored } from './storage'

export type ChatState = {
  session: Session | null
  messages: Message[]
  cursor: string | null
  generation: Generation | null
  generationId: string | null
  question: string
  partial: string
  pending: PendingRequest | null
  phase:
    | 'loading'
    | 'ready'
    | 'sending'
    | 'streaming'
    | 'recovering'
    | 'failed'
    | 'cancelled'
    | 'unconfirmed'
    | 'error'
  error: string
  authExpired: boolean
  loadingMore: boolean
  cancelling: boolean
  storageWarning: boolean
}
export const EMPTY_CHAT: ChatState = {
  session: null,
  messages: [],
  cursor: null,
  generation: null,
  generationId: null,
  question: '',
  partial: '',
  pending: null,
  phase: 'loading',
  error: '',
  authExpired: false,
  loadingMore: false,
  cancelling: false,
  storageWarning: false,
}
const busy = (state: ChatState) => ['sending', 'streaming', 'recovering'].includes(state.phase)
export const chatBusy = busy
const uniqueMessages = (messages: Message[]) => [
  ...new Map(messages.map((m) => [m.id, m])).values(),
]

/** One controller per authenticated layout. Navigation never cancels server generation. */
export class ChatController {
  private snapshot: Record<string, ChatState> = {}
  private listeners = new Set<() => void>()
  private streams = new Map<string, AbortController>()
  private pollers = new Map<string, ReturnType<typeof setTimeout>>()
  private loads = new Map<string, Promise<void>>()
  private revisions = new Map<string, number>()
  private deleted = new Set<string>()
  private alive = true
  activeScope = 'new'
  setScope(scope: string) {
    this.activeScope = scope
  }
  setAcceptedHandler(handler: (sessionId: string, origin: string) => void) {
    this.onAccepted = handler
  }
  onAccepted: (sessionId: string, origin: string) => void = () => {}
  constructor(
    readonly adapter: ChatAdapter,
    private userId: string,
    private onSessionsChanged: () => void = () => {},
    private onGraphChanged: (sessionId: string) => void = () => {}
  ) {}
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  getSnapshot = () => this.snapshot
  getServerSnapshot = () => SERVER_SNAPSHOT
  state(scope: string) {
    return this.snapshot[scope] ?? EMPTY_CHAT
  }
  private storageKey(scope: string) {
    return `graphgrep:chat:${this.userId}:${scope}`
  }
  private patch(scope: string, patch: Partial<ChatState>) {
    if (!this.alive || this.deleted.has(scope)) return
    const next = { ...this.state(scope), ...patch }
    const saved = writeStored(this.storageKey(scope), {
      question: next.question,
      pending: next.pending,
      generationId: next.generationId,
    })
    this.snapshot = { ...this.snapshot, [scope]: { ...next, storageWarning: !saved } }
    this.listeners.forEach((listener) => listener())
  }
  setQuestion(scope: string, question: string) {
    this.patch(scope, { question })
  }
  private fail(scope: string, error: unknown, phase: ChatState['phase'] = 'error') {
    if (error instanceof ChatApiError && [401, 404].includes(error.status))
      this.patch(scope, { messages: [], session: null, partial: '' })
    this.patch(scope, {
      error: errorMessage(error),
      phase,
      authExpired: error instanceof ChatApiError && error.status === 401,
    })
  }
  load(scope: string): Promise<void> {
    const existing = this.loads.get(scope)
    if (existing) return existing
    const job = this.loadState(scope)
    this.loads.set(scope, job)
    void job.finally(() => this.loads.delete(scope))
    return job
  }
  private async loadState(scope: string) {
    if (busy(this.state(scope))) return
    const stored = readStored(this.storageKey(scope), recoverySchema)
    if (!this.snapshot[scope]) this.patch(scope, { ...stored, phase: 'loading' })
    if (scope === 'new') {
      this.patch(scope, { phase: this.state(scope).pending ? 'unconfirmed' : 'ready' })
      return
    }
    const revision = (this.revisions.get(scope) ?? 0) + 1
    this.revisions.set(scope, revision)
    try {
      const [session, page] = await Promise.all([
        this.adapter.session(scope),
        this.adapter.messages(scope),
      ])
      if (revision !== this.revisions.get(scope) || busy(this.state(scope))) return
      this.patch(scope, {
        session,
        messages: page.data,
        cursor: page.page.nextCursor,
        phase: 'ready',
        error: '',
      })
      const generationId =
        session.activeGenerationId ?? session.lastGenerationId ?? this.state(scope).generationId
      if (generationId) {
        const generation = await this.adapter.generation(generationId)
        const latestUser = page.data.findLast((message) => message.role === 'user')
        if (generation.sessionId === scope && generation.userMessageId === latestUser?.id) {
          this.patch(scope, { generationId, generation, pending: null })
          if (activeGeneration(generation.status)) this.recover(scope, generationId)
          else
            this.patch(scope, {
              phase:
                generation.status === 'completed'
                  ? 'ready'
                  : (generation.status as 'failed' | 'cancelled'),
            })
        } else this.patch(scope, { generationId: null, generation: null })
      } else if (this.state(scope).pending) this.patch(scope, { phase: 'unconfirmed' })
    } catch (error) {
      this.fail(scope, error)
    }
  }
  async older(scope: string) {
    const state = this.state(scope)
    if (!state.cursor || state.loadingMore) return
    this.patch(scope, { loadingMore: true, error: '' })
    try {
      const page = await this.adapter.messages(scope, state.cursor)
      this.patch(scope, {
        messages: uniqueMessages([...page.data, ...this.state(scope).messages]),
        cursor: page.page.nextCursor,
      })
    } catch (error) {
      this.patch(scope, { error: errorMessage(error) })
    } finally {
      this.patch(scope, { loadingMore: false })
    }
  }
  async send(scope: string, body?: ChatRequest) {
    const state = this.state(scope)
    if (busy(state) || state.phase === 'loading') return
    const question = state.question.trim()
    if (!body && (!question || [...question].length > 10000)) return
    const pending = {
      key: crypto.randomUUID(),
      body: body ?? { ...(scope !== 'new' ? { sessionId: scope } : {}), userMessage: question },
    }
    await this.transmit(scope, pending)
  }
  async retry(scope: string) {
    const state = this.state(scope)
    if (busy(state)) return
    if (state.pending) {
      await this.transmit(scope, state.pending)
      return
    }
    if (state.generation && ['failed', 'cancelled'].includes(state.generation.status)) {
      await this.send(scope, { sessionId: scope, retryOfGenerationId: state.generation.id })
    } else await this.load(scope)
  }
  private accept(
    scope: string,
    originalScope: string,
    event: Extract<StreamEvent, { event: 'accepted' }>,
    controller: AbortController
  ) {
    const id = event.data.sessionId
    if (scope !== id) this.patch(id, { ...this.state(scope) })
    this.streams.delete(scope)
    this.streams.set(id, controller)
    const state = this.state(id)
    const content =
      state.pending && 'userMessage' in state.pending.body
        ? state.pending.body.userMessage
        : state.question
    const message: Message = {
      id: event.data.userMessageId,
      sessionId: id,
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    }
    this.patch(id, {
      phase: 'streaming',
      pending: null,
      question: '',
      generationId: event.data.generationId,
      messages: uniqueMessages([...state.messages, message]),
    })
    if (scope !== id) this.patch(scope, { ...EMPTY_CHAT, phase: 'ready' })
    this.onAccepted(id, originalScope)
    this.onSessionsChanged()
    return id
  }
  private async transmit(origin: string, pending: PendingRequest) {
    let scope = origin
    let terminal = false
    let lastSeq = 0
    const controller = new AbortController()
    this.revisions.set(origin, (this.revisions.get(origin) ?? 0) + 1)
    this.streams.set(scope, controller)
    this.patch(scope, {
      phase: 'sending',
      pending,
      partial: '',
      error: '',
      generation: null,
      generationId: null,
    })
    // A stalled socket must not leave the composer locked forever; reconcile via GET.
    let watchdog = setTimeout(() => controller.abort(), 45000)
    try {
      const replay = await this.adapter.send(
        pending,
        (event) => {
          clearTimeout(watchdog)
          watchdog = setTimeout(() => controller.abort(), 45000)
          if (event.event === 'accepted') scope = this.accept(scope, origin, event, controller)
          else if (event.data.generationId !== this.state(scope).generationId)
            throw new Error('Generation mismatch')
          else if (event.event === 'delta') {
            if (event.data.seq <= lastSeq) return
            if (event.data.seq !== lastSeq + 1) throw new Error('Missing stream delta')
            lastSeq = event.data.seq
            this.patch(scope, { partial: this.state(scope).partial + event.data.text })
          } else {
            terminal = true
            if (event.event === 'completed') this.onGraphChanged(scope)
          }
        },
        controller.signal
      )
      if (replay) {
        const id = replay.sessionId
        if (scope !== id) this.patch(id, { ...this.state(scope) })
        this.patch(id, { generationId: replay.id, generation: replay, pending: null, question: '' })
        if (scope !== id) this.patch(scope, { ...EMPTY_CHAT, phase: 'ready' })
        scope = id
        this.onAccepted(id, origin)
      }
    } catch (error) {
      if (!this.alive || this.deleted.has(scope)) return
      if (error instanceof ChatApiError && error.generationId) {
        this.patch(scope, { generationId: error.generationId, pending: null })
      } else if (!this.state(scope).generationId) {
        const definitive = error instanceof ChatApiError && error.status < 500
        this.fail(scope, error, definitive ? 'ready' : 'unconfirmed')
        if (definitive) this.patch(scope, { pending: null })
      }
    } finally {
      clearTimeout(watchdog)
      this.streams.delete(scope)
      if (this.alive && !this.deleted.has(scope) && this.state(scope).generationId) {
        if (!terminal)
          this.patch(scope, {
            error: '저장된 답변 상태를 확인하고 있어요. 질문을 다시 보내지 않아도 돼요.',
          })
        this.recover(scope, this.state(scope).generationId!)
      }
    }
  }
  recover(scope: string, generationId: string) {
    clearTimeout(this.pollers.get(scope))
    this.patch(scope, { phase: 'recovering', generationId })
    void this.poll(scope, generationId)
  }
  private async poll(scope: string, generationId: string) {
    if (!this.alive || this.deleted.has(scope)) return
    try {
      const generation = await this.adapter.generation(generationId)
      if (this.state(scope).generationId !== generationId) return
      if (generation.sessionId !== scope) throw new Error('Generation mismatch')
      this.patch(scope, { generation, pending: null })
      if (!activeGeneration(generation.status)) {
        const [page, session] = await Promise.all([
          this.adapter.messages(scope),
          this.adapter.session(scope),
        ])
        if (this.state(scope).generationId !== generationId) return
        const latestId = session.activeGenerationId ?? session.lastGenerationId
        if (latestId && latestId !== generationId) {
          this.recover(scope, latestId)
          return
        }
        this.patch(scope, {
          session,
          messages: uniqueMessages([...this.state(scope).messages, ...page.data]),
          cursor:
            this.state(scope).messages.length > 20
              ? this.state(scope).cursor
              : page.page.nextCursor,
          phase:
            generation.status === 'completed'
              ? 'ready'
              : (generation.status as 'failed' | 'cancelled'),
          partial: '',
          error: '',
          cancelling: false,
        })
        this.onSessionsChanged()
        if (generation.status === 'completed' && session.title === '새 대화') {
          this.scheduleTitleRefresh(scope, generationId)
        }
        return
      }
    } catch (error) {
      if (error instanceof ChatApiError && [401, 404].includes(error.status)) {
        this.fail(scope, error)
        return
      }
      this.patch(scope, { error: '연결이 끊겼어요. 2초마다 저장된 상태를 다시 확인하고 있어요.' })
    }
    if (this.alive && !this.deleted.has(scope))
      this.pollers.set(
        scope,
        setTimeout(() => {
          void this.poll(scope, generationId)
        }, 2000)
      )
  }
  private scheduleTitleRefresh(scope: string, generationId: string, attempt = 0) {
    this.pollers.set(
      scope,
      setTimeout(() => {
        void this.refreshTitle(scope, generationId, attempt)
      }, 2000)
    )
  }
  private async refreshTitle(scope: string, generationId: string, attempt: number) {
    if (
      !this.alive ||
      this.deleted.has(scope) ||
      this.state(scope).generationId !== generationId ||
      busy(this.state(scope))
    )
      return
    try {
      const session = await this.adapter.session(scope)
      if (!this.alive || this.state(scope).generationId !== generationId) return
      this.patch(scope, { session })
      if (session.title !== '새 대화') {
        this.onSessionsChanged()
        return
      }
    } catch {
      return
    }
    if (attempt < 9) this.scheduleTitleRefresh(scope, generationId, attempt + 1)
  }
  async cancel(scope: string) {
    const state = this.state(scope)
    if (!state.generationId || state.cancelling) return
    this.patch(scope, { cancelling: true })
    try {
      const generation = await this.adapter.cancel(state.generationId)
      this.streams.get(scope)?.abort()
      this.patch(scope, { generation })
      this.recover(scope, generation.id)
    } catch (error) {
      this.patch(scope, { error: errorMessage(error) })
    } finally {
      this.patch(scope, { cancelling: false })
    }
  }
  forget(scope: string) {
    this.deleted.add(scope)
    this.streams.get(scope)?.abort()
    clearTimeout(this.pollers.get(scope))
    writeStored(this.storageKey(scope), null)
    const next = { ...this.snapshot }
    delete next[scope]
    this.snapshot = next
    this.listeners.forEach((listener) => listener())
  }
  activate() {
    this.alive = true
  }
  dispose() {
    this.alive = false
    this.streams.forEach((controller) => controller.abort())
    this.pollers.forEach((timer) => clearTimeout(timer))
  }
}
const SERVER_SNAPSHOT: Record<string, ChatState> = {}
