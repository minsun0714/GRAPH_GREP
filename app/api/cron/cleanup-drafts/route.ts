import { createHash, timingSafeEqual } from 'node:crypto'
import { cleanupExpiredDrafts } from '@/lib/draft-cleanup'

export const maxDuration = 60

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 32)
    return Response.json(
      { error: '정리 작업 설정이 필요해요.', code: 'CLEANUP_UNAVAILABLE' },
      { status: 503 }
    )
  const expected = createHash('sha256').update(`Bearer ${secret}`).digest()
  const actual = createHash('sha256')
    .update(req.headers.get('authorization') ?? '')
    .digest()
  if (!timingSafeEqual(expected, actual))
    return Response.json({ error: '인증이 필요해요.', code: 'UNAUTHORIZED' }, { status: 401 })
  try {
    return Response.json(
      { data: await cleanupExpiredDrafts() },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch {
    console.error('[cleanup-drafts] Cleanup failed')
    return Response.json(
      { error: '정리 작업을 완료하지 못했어요.', code: 'CLEANUP_FAILED' },
      { status: 503 }
    )
  }
}
