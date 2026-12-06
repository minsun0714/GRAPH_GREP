import { z } from 'zod'
import { consumeSse } from './sse'
import {
  draftSchema,
  generationSchema,
  messageSchema,
  pageSchema,
  sessionSchema,
  type ChatAdapter,
} from './contracts'

export class ChatApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public generationId?: string
  ) {
    super(message)
  }
}
const errorSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
  details: z.object({ generationId: z.string().optional() }).optional(),
})
async function checked(response: Response) {
  if (response.ok) return response
  const parsed = errorSchema.safeParse(await response.json().catch(() => null))
  throw new ChatApiError(
    response.status,
    parsed.success ? (parsed.data.code ?? '') : '',
    '요청을 완료하지 못했어요.',
    parsed.success ? parsed.data.details?.generationId : undefined
  )
}
async function request<T>(url: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await checked(await fetch(url, { cache: 'no-store', ...init }))
  return schema.parse(await response.json())
}
const body = (value: unknown, method = 'POST'): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(value),
})
const idPath = (id: string) => `/api/sessions/${encodeURIComponent(id)}`
const pageQuery = (cursor?: string) =>
  `?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`

/** Production always uses same-origin APIs. No fallback to simulated data. */
export const apiAdapter: ChatAdapter = {
  sessions: (cursor, signal) =>
    request(`/api/sessions${pageQuery(cursor)}`, pageSchema(sessionSchema), { signal }),
  async session(id, signal) {
    return (await request(idPath(id), z.object({ data: sessionSchema }), { signal })).data
  },
  async rename(id, title) {
    return (await request(idPath(id), z.object({ data: sessionSchema }), body({ title }, 'PATCH')))
      .data
  },
  async remove(id) {
    await checked(await fetch(idPath(id), { method: 'DELETE' }))
  },
  messages: (id, cursor, signal) =>
    request(`${idPath(id)}/messages${pageQuery(cursor)}`, pageSchema(messageSchema), { signal }),
  async generation(id, signal) {
    return (
      await request(
        `/api/generations/${encodeURIComponent(id)}`,
        z.object({ data: generationSchema }),
        { signal }
      )
    ).data
  },
  async cancel(id) {
    return (
      await request(
        `/api/generations/${encodeURIComponent(id)}/cancel`,
        z.object({ data: generationSchema }),
        body({})
      )
    ).data
  },
  async draft(signal) {
    const response = await fetch('/api/draft', { cache: 'no-store', signal })
    if (response.status === 404) return null
    await checked(response)
    return z.object({ data: draftSchema }).parse(await response.json()).data
  },
  async send(pending, onEvent, signal) {
    const response = await checked(
      await fetch('/api/chat', {
        ...body(pending.body),
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': pending.key },
        signal,
      })
    )
    const contentType = response.headers.get('Content-Type') ?? ''
    if (contentType.includes('application/json')) {
      return z
        .object({ data: generationSchema, replayed: z.literal(true) })
        .parse(await response.json()).data
    }
    if (!contentType.includes('text/event-stream') || !response.body)
      throw new Error('Unexpected chat response')
    await consumeSse(response.body, onEvent)
    return null
  },
}
export function errorMessage(error: unknown): string {
  if (error instanceof ChatApiError) {
    if (error.status === 401)
      return '로그인이 만료됐어요. 입력한 질문을 유지했으니 다시 로그인해 주세요.'
    if (error.status === 404) return '대화를 찾을 수 없어요. 삭제되었거나 접근할 수 없는 대화예요.'
    if (error.code === 'CONTEXT_LIMIT_EXCEEDED')
      return '대화가 길어졌어요. 새 대화에서 질문을 이어가 주세요.'
    if (error.status === 429) return '요청이 많아요. 잠시 기다린 뒤 다시 시도해 주세요.'
    if (error.status === 409) return '대화 상태가 바뀌었어요. 저장된 상태를 다시 확인해 주세요.'
  }
  return '연결을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'
}
