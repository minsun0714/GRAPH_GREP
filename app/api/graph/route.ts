import { NextResponse } from 'next/server'
import { unstable_rethrow } from 'next/navigation'
import { z } from 'zod'
import { topicFilter } from '@/lib/tags/model'
import { auth } from '@/lib/auth'
import { getGlobalGraph } from '@/lib/graph/globalGraph'

const querySchema = z
  .object({
    tag: topicFilter,
    q: z
      .string()
      .refine((value) => [...value].length <= 100)
      .transform((value) => value.trim())
      .default(''),
  })
  .strict()
const HEADERS = { 'Cache-Control': 'no-store' }
function failure(error: string, code: string, status: number) {
  return NextResponse.json({ error, code }, { status, headers: HEADERS })
}
export async function GET(req: Request) {
  try {
    const session = await auth()
    if (!session?.user?.id) return failure('인증 필요', 'UNAUTHENTICATED', 401)
    const params = new URL(req.url).searchParams
    const parsed = querySchema.safeParse(Object.fromEntries(params))
    if (!parsed.success || params.getAll('q').length > 1)
      return failure('검색어는 100자 이내로 입력해 주세요.', 'VALIDATION_ERROR', 400)
    const graph = await getGlobalGraph(session.user.id, parsed.data.q, parsed.data.tag)
    return NextResponse.json({ data: graph }, { headers: HEADERS })
  } catch (error) {
    unstable_rethrow(error)
    console.error('[GET /api/graph]', error)
    return failure('그래프를 불러오지 못했어요.', 'INTERNAL_ERROR', 500)
  }
}
