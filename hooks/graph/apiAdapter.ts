import { z } from 'zod'
import {
  conceptSchema,
  conceptUpdateSchema,
  extractionSchema,
  graphSchema,
  type GraphAdapter,
  type GlobalGraphAdapter,
} from './contracts'

export class GraphApiError extends Error {
  constructor(
    public status: number,
    public code: string
  ) {
    super('Graph request failed')
  }
}
async function checked(response: Response) {
  if (response.ok) return response
  const payload: unknown = await response.json().catch(() => null)
  const parsed = z.object({ code: z.string().optional() }).safeParse(payload)
  throw new GraphApiError(response.status, parsed.success ? (parsed.data.code ?? '') : '')
}
async function request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await checked(await fetch(path, { cache: 'no-store', ...init }))
  return z.object({ data: schema }).parse(await response.json()).data
}
const conceptPath = (id: string) => `/api/concepts/${encodeURIComponent(id)}`
export const graphApiAdapter: GraphAdapter = {
  graph: (id, signal) =>
    request(`/api/sessions/${encodeURIComponent(id)}/graph`, graphSchema, { signal }),
  concept: (id, sessionId, signal) =>
    request(
      `${conceptPath(id)}${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''}`,
      conceptSchema,
      {
        signal,
      }
    ),
  update: (id, input) =>
    request(conceptPath(id), conceptSchema, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(conceptUpdateSchema.parse(input)),
    }),
  async remove(id) {
    await checked(await fetch(conceptPath(id), { method: 'DELETE' }))
  },
  retry: (id, key) =>
    request(`/api/extractions/${encodeURIComponent(id)}/retry`, extractionSchema, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: '{}',
    }),
}
export function graphErrorMessage(error: unknown): string {
  if (error instanceof GraphApiError) {
    if (error.status === 401) return '로그인이 만료됐어요. 다시 로그인한 뒤 시도해 주세요.'
    if (error.status === 404) return '대화 또는 개념을 찾을 수 없어요. 삭제되었을 수 있어요.'
    if (error.status === 409)
      return '다른 변경과 겹쳤어요. 최신 내용을 확인해 주세요. 같은 개념명은 사용할 수 없어요.'
    if (error.status === 400) return '개념명과 설명의 길이를 확인해 주세요.'
    if (error.status === 429) return '요청이 많아요. 잠시 후 다시 시도해 주세요.'
  }
  return '변경 내용을 확인하지 못했어요. 연결을 확인하고 다시 시도해 주세요.'
}

export const globalGraphApiAdapter: GlobalGraphAdapter = {
  graph: (query, signal, tag) =>
    request(
      `/api/graph?q=${encodeURIComponent(query)}${tag ? `&tag=${encodeURIComponent(tag)}` : ''}`,
      graphSchema,
      { signal }
    ),
  concept: (id, signal) => request(conceptPath(id), conceptSchema, { signal }),
}
