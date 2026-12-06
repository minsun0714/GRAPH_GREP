import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { scheduleTags } from '@/lib/tags/classify'
export const maxDuration = 300
/** Called automatically by the authenticated knowledge views; no manual tagging workflow. */
export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: '인증 필요' }, { status: 401 })
  if (req.headers.get('origin') !== new URL(req.url).origin)
    return NextResponse.json({ error: '잘못된 요청' }, { status: 403 })
  const accepted = await scheduleTags(session.user.id)
  return NextResponse.json({ accepted }, { status: 202, headers: { 'Cache-Control': 'no-store' } })
}
