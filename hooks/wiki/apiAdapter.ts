import { z } from 'zod'
import { conceptSchema } from '@/hooks/graph/contracts'
import { wikiSchema, wikiSummarySchema, wikiJobSchema, type WikiAdapter } from './contracts'
export class WikiApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public jobId?: string
  ) {
    super(code)
  }
}
async function checked(response: Response) {
  if (response.ok) return response
  const parsed = z
    .object({
      code: z.string().optional(),
      details: z.object({ jobId: z.string().optional() }).optional(),
    })
    .safeParse(await response.json().catch(() => null))
  throw new WikiApiError(
    response.status,
    parsed.success ? (parsed.data.code ?? '') : '',
    parsed.success ? parsed.data.details?.jobId : undefined
  )
}
async function request<T>(url: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await checked(await fetch(url, { cache: 'no-store', ...init }))
  return schema.parse(await response.json())
}
const path = (id: string) => `/api/wiki/${encodeURIComponent(id)}`
export const wikiApiAdapter: WikiAdapter = {
  async read(selection, signal) {
    const query = new URLSearchParams(selection.sessionId ? { sessionId: selection.sessionId } : {})
    // Do not send the graph's possibly stale sectionKey: the server resolves session context.
    try {
      return (
        await request(`${path(selection.conceptId)}?${query}`, z.object({ data: wikiSchema }), {
          signal,
        })
      ).data
    } catch (error) {
      if (
        selection.sessionId &&
        error instanceof WikiApiError &&
        error.status === 404 &&
        error.code !== 'WIKI_NOT_FOUND'
      )
        return (
          await request(path(selection.conceptId), z.object({ data: wikiSchema }), { signal })
        ).data
      throw error
    }
  },
  async concept(selection, signal) {
    const query = new URLSearchParams(selection.sessionId ? { sessionId: selection.sessionId } : {})
    return (
      await request(
        `/api/concepts/${encodeURIComponent(selection.conceptId)}?${query}`,
        z.object({ data: conceptSchema }),
        { signal }
      )
    ).data
  },
  list(q, cursor, signal, tag) {
    const query = new URLSearchParams({ q, limit: '20' })
    if (cursor) query.set('cursor', cursor)
    if (tag) query.set('tag', tag)
    return request(
      `/api/wiki?${query}`,
      z.object({
        data: z.array(wikiSummarySchema),
        page: z.object({ nextCursor: z.string().nullable() }),
      }),
      { signal }
    )
  },
  async generate(selection, key) {
    return (
      await request(`${path(selection.conceptId)}/generations`, z.object({ data: wikiJobSchema }), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: JSON.stringify({ sessionId: selection.sessionId }),
      })
    ).data
  },
  async job(id, signal) {
    return (
      await request(`/api/wiki-jobs/${encodeURIComponent(id)}`, z.object({ data: wikiJobSchema }), {
        signal,
      })
    ).data
  },
  async remove(id) {
    await checked(await fetch(path(id), { method: 'DELETE' }))
  },
}
export function wikiError(error: unknown): string {
  if (error instanceof WikiApiError) {
    if (error.status === 401) return '로그인이 만료됐어요. 다시 로그인하면 이어갈 수 있어요.'
    if (error.status === 429) return '요청이 많아요. 잠시 후 다시 시도해 주세요.'
    if (error.code === 'NO_SOURCE_MESSAGES')
      return '완성된 대화가 필요해요. 답변이 완성된 뒤 다시 시도해 주세요.'
    if (error.status === 409)
      return '이 개념의 작업이 진행 중이에요. 잠시 후 상태를 다시 확인해 주세요.'
    if (error.status === 404) return '위키 또는 원본을 찾을 수 없어요. 목록에서 다시 선택해 주세요.'
  }
  return '연결을 확인하고 다시 시도해 주세요. 저장된 위키는 그대로예요.'
}
